-- =====================================================================
-- Verification tests for supabase/migrations/002_approval_workflow.sql
-- Run in Supabase SQL Editor AFTER applying 002_approval_workflow.sql.
-- Everything executes inside a single transaction and rolls back cleanly.
-- =====================================================================
begin;

create temp table _test_results (
  test_case text,
  passed boolean,
  details jsonb
) on commit drop;

do $$
declare
  v_info_id int;
  v_math_id int;
  v_room_info int;
  v_room_math int;
  v_student uuid := gen_random_uuid();
  v_teacher uuid := gen_random_uuid();
  v_chef_info uuid := gen_random_uuid();
  v_chef_math uuid := gen_random_uuid();
  v_res_a jsonb;
  v_res_c1 jsonb;
  v_res_c2 jsonb;
  v_res_d1 jsonb;
  v_res_d2 jsonb;
  v_notif_info int;
  v_notif_math int;
  v_pending_cnt int;
  v_err text;
  v_b_student bigint;
  v_b_reunion bigint;
  v_b_arb bigint;
  v_b_eq1 bigint;
begin
  select id into v_info_id from entities where name = 'Département d''Informatique' limit 1;
  select id into v_math_id from entities where name = 'Département de Mathématiques' limit 1;
  select id into v_room_info from rooms where entity_id = v_info_id and status = 'disponible' order by capacity_max desc, id limit 1;
  select id into v_room_math from rooms where entity_id = v_math_id and status = 'disponible' order by capacity_max desc, id limit 1;

  -- Create isolated test auth users + profiles (rolled back at end)
  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_student,   'test_etu@demo.dz',  'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Test Étudiant"}'::jsonb, now(), now()),
    (v_teacher,   'test_ens@demo.dz',  'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Test Enseignant"}'::jsonb, now(), now()),
    (v_chef_info, 'test_ci@demo.dz',   'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Chef Info"}'::jsonb, now(), now()),
    (v_chef_math, 'test_cm@demo.dz',   'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Chef Math"}'::jsonb, now(), now());

  update profiles set role = 'etudiant',         entity_id = v_info_id where id = v_student;
  update profiles set role = 'enseignant',       entity_id = v_info_id where id = v_teacher;
  update profiles set role = 'chef_departement', entity_id = v_info_id where id = v_chef_info;
  update profiles set role = 'chef_departement', entity_id = v_math_id where id = v_chef_math;

  -- (a0) Student trying non-libre usage ('cours') is rejected
  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_res_a := request_booking(
    v_room_info,
    timestamptz '2027-06-15 08:00:00+01',
    timestamptz '2027-06-15 09:30:00+01',
    'Tentative cours étudiant',
    'cours',
    10
  );
  insert into _test_results values (
    '(a0) Student non-libre usage rejected',
    (v_res_a->>'status' = 'refuse' and v_res_a->>'code' = 'usage_non_autorise'),
    v_res_a
  );

  -- (a) Student request (libre) -> en_attente + chef of room's entity gets notification (other chef does not)
  v_res_a := request_booking(
    v_room_info,
    timestamptz '2027-06-15 08:00:00+01',
    timestamptz '2027-06-15 09:30:00+01',
    'Révision test (a)',
    'libre',
    10
  );
  v_b_student := (v_res_a->>'booking_id')::bigint;

  select count(*) into v_notif_info from notifications where user_id = v_chef_info and booking_id = v_b_student;
  select count(*) into v_notif_math from notifications where user_id = v_chef_math and booking_id = v_b_student;

  insert into _test_results values (
    '(a) Student libre -> en_attente + scoped chef notification',
    (v_res_a->>'status' = 'en_attente' and v_notif_info = 1 and v_notif_math = 0),
    jsonb_build_object('result', v_res_a, 'chef_info_notifs', v_notif_info, 'chef_math_notifs', v_notif_math)
  );

  -- (b) Chef of another entity cannot validate it (and does not see it in list_pending_requests)
  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_math, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_math::text, true);

  select count(*) into v_pending_cnt from list_pending_requests() where booking_id = v_b_student;

  v_err := null;
  begin
    perform validate_booking(v_b_student, true, null);
  exception when others then
    v_err := sqlerrm;
  end;

  insert into _test_results values (
    '(b) Chef of another entity blocked from validating',
    (v_err is not null and v_pending_cnt = 0),
    jsonb_build_object('error', v_err, 'visible_in_other_chef_pending_list', v_pending_cnt)
  );

  -- (e) Refusal without reason by authorized chef is rejected
  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_info, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_info::text, true);

  v_err := null;
  begin
    perform validate_booking(v_b_student, false, '   ');
  exception when others then
    v_err := sqlerrm;
  end;

  insert into _test_results values (
    '(e) Refusal without reason rejected',
    (v_err like '%motif de refus est obligatoire%'),
    jsonb_build_object('error', v_err)
  );

  -- (c) Examen on a slot held by a reunion goes to arbitrage
  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_info, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_info::text, true);

  v_res_c1 := request_booking(
    v_room_info,
    timestamptz '2027-06-16 10:00:00+01',
    timestamptz '2027-06-16 12:00:00+01',
    'Réunion test (c)',
    'reunion',
    10
  );
  v_b_reunion := (v_res_c1->>'booking_id')::bigint;

  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);

  v_res_c2 := request_booking(
    v_room_info,
    timestamptz '2027-06-16 10:00:00+01',
    timestamptz '2027-06-16 12:00:00+01',
    'Examen test (c)',
    'examen',
    20
  );
  v_b_arb := (v_res_c2->>'booking_id')::bigint;

  insert into _test_results values (
    '(c) Examen over reunion -> arbitrage + displaces_id',
    (v_res_c1->>'status' = 'confirmee'
      and v_res_c2->>'status' = 'arbitrage'
      and (v_res_c2->>'displaces_id')::bigint = v_b_reunion),
    jsonb_build_object('reunion', v_res_c1, 'examen', v_res_c2)
  );

  -- (d) Two equal-priority requests on same slot: second gets conflit with 3 alternatives
  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);

  v_res_d1 := request_booking(
    v_room_info,
    timestamptz '2027-06-17 14:00:00+01',
    timestamptz '2027-06-17 15:30:00+01',
    'Cours 1 (d)',
    'cours',
    15
  );
  v_b_eq1 := (v_res_d1->>'booking_id')::bigint;

  v_res_d2 := request_booking(
    v_room_info,
    timestamptz '2027-06-17 14:00:00+01',
    timestamptz '2027-06-17 15:30:00+01',
    'Cours 2 (d)',
    'cours',
    15
  );

  insert into _test_results values (
    '(d) Equal-priority second request -> conflit with 3 alternatives',
    (v_res_d1->>'status' = 'en_attente'
      and v_res_d2->>'status' = 'conflit'
      and jsonb_array_length(v_res_d2->'alternatives') = 3),
    jsonb_build_object('first', v_res_d1, 'second', v_res_d2)
  );
end $$;

select test_case, passed, details from _test_results order by test_case;

rollback;
