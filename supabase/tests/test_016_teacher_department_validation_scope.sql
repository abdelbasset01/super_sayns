-- Run in Supabase SQL Editor after migrations through 016 and seed.sql.
-- Verifies department-request visibility and validation follow both scope rules.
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
  v_physics_id int;
  v_faculty_id int;
  v_admin_id int;
  v_room_id int;
  v_booking_id bigint;
  v_teacher uuid := gen_random_uuid();
  v_chef_info uuid := gen_random_uuid();
  v_chef_math uuid := gen_random_uuid();
  v_chef_physics uuid := gen_random_uuid();
  v_ats uuid := gen_random_uuid();
  v_faculty uuid := gen_random_uuid();
  v_start timestamptz := date_trunc('day', now() + interval '400 days') + interval '10 hours';
  v_end timestamptz := date_trunc('day', now() + interval '400 days') + interval '11 hours';
  v_result jsonb;
  v_count int;
  v_error text;
begin
  select id into v_info_id from entities where name = 'Département d''Informatique' limit 1;
  select id into v_math_id from entities where name = 'Département de Mathématiques' limit 1;
  select id into v_physics_id from entities where name = 'Département de Physique' limit 1;
  select id into v_admin_id from entities where kind = 'administration' order by id limit 1;
  select e.id into v_faculty_id
    from entities e
    join buildings b on b.faculty_id = e.id
   where e.kind = 'faculte'
   order by e.id
   limit 1;

  select r.id into v_room_id
    from rooms r
    join buildings b on b.id = r.building_id
   where r.entity_id = v_info_id
     and r.status = 'disponible'
     and b.faculty_id = v_faculty_id
     and not exists (
       select 1 from bookings bk
        where bk.room_id = r.id
          and bk.status in ('en_attente', 'confirmee')
          and bk.start_at < v_end
          and bk.end_at > v_start
     )
   order by r.id
   limit 1;

  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_teacher, 'queue_teacher_' || left(v_teacher::text, 8) || '@test.invalid', 'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_chef_info, 'queue_chef_info_' || left(v_chef_info::text, 8) || '@test.invalid', 'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_chef_math, 'queue_chef_math_' || left(v_chef_math::text, 8) || '@test.invalid', 'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_chef_physics, 'queue_chef_physics_' || left(v_chef_physics::text, 8) || '@test.invalid', 'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_ats, 'queue_ats_' || left(v_ats::text, 8) || '@test.invalid', 'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_faculty, 'queue_faculty_' || left(v_faculty::text, 8) || '@test.invalid', 'authenticated', 'authenticated', '{}'::jsonb, '{}'::jsonb, now(), now());

  update profiles set role = 'enseignant', entity_id = v_info_id where id = v_teacher;
  update profiles set role = 'chef_departement', entity_id = v_info_id where id = v_chef_info;
  update profiles set role = 'chef_departement', entity_id = v_math_id where id = v_chef_math;
  update profiles set role = 'chef_departement', entity_id = v_physics_id where id = v_chef_physics;
  update profiles set role = 'ats', entity_id = v_admin_id where id = v_ats;
  update profiles set role = 'faculte', entity_id = v_faculty_id where id = v_faculty;

  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  v_result := request_booking(v_room_id, v_start, v_end, 'Test réunion en attente', 'reunion', 5);
  v_booking_id := (v_result->>'booking_id')::bigint;

  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_info, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_info::text, true);
  select count(*) into v_count
    from list_pending_requests()
   where booking_id = v_booking_id and status = 'en_attente' and room_id = v_room_id;
  insert into _test_results values (
    'Teacher reunion request appears for current department chef',
    v_result->>'status' = 'en_attente' and v_count = 1,
    jsonb_build_object('booking', v_result, 'visible_count', v_count)
  );

  update rooms set entity_id = v_math_id where id = v_room_id;
  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_info, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_info::text, true);
  select count(*) into v_count from list_pending_requests() where booking_id = v_booking_id;
  insert into _test_results values (
    'Teacher department chef retains request after room reassignment',
    v_count = 1,
    jsonb_build_object('teacher_department_chef_visible_count', v_count)
  );

  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_math, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_math::text, true);
  select count(*) into v_count from list_pending_requests() where booking_id = v_booking_id;
  insert into _test_results values (
    'Reassigned department room appears for new chef',
    v_count = 1,
    jsonb_build_object('new_chef_visible_count', v_count)
  );

  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_physics, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_physics::text, true);
  select count(*) into v_count from list_pending_requests() where booking_id = v_booking_id;
  insert into _test_results values (
    'Unrelated department chef cannot see request',
    v_count = 0,
    jsonb_build_object('unrelated_chef_visible_count', v_count)
  );

  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_info, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_info::text, true);
  v_error := null;
  begin
    perform validate_booking(v_booking_id, false, 'Validation scope regression test');
  exception when others then
    v_error := sqlerrm;
  end;
  update bookings set status = 'en_attente' where id = v_booking_id;
  insert into _test_results values (
    'Teacher department chef can validate after room reassignment',
    v_error is null,
    jsonb_build_object('error', v_error)
  );

  perform set_config('request.jwt.claims', json_build_object('sub', v_chef_physics, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef_physics::text, true);
  v_error := null;
  begin
    perform validate_booking(v_booking_id, false, 'Validation scope regression test');
  exception when others then
    v_error := sqlerrm;
  end;
  insert into _test_results values (
    'Unrelated department chef cannot validate request',
    v_error like '%périmètre de votre département%',
    jsonb_build_object('error', v_error)
  );

  update rooms set entity_id = v_faculty_id where id = v_room_id;
  perform set_config('request.jwt.claims', json_build_object('sub', v_ats, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats::text, true);
  select count(*) into v_count from list_pending_requests() where booking_id = v_booking_id;
  insert into _test_results values (
    'Shared-room request appears for ATS',
    v_count = 1,
    jsonb_build_object('ats_visible_count', v_count)
  );

  perform set_config('request.jwt.claims', json_build_object('sub', v_faculty, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_faculty::text, true);
  select count(*) into v_count from list_pending_requests() where booking_id = v_booking_id;
  insert into _test_results values (
    'Shared-room request appears for faculty',
    v_count = 1,
    jsonb_build_object('faculty_visible_count', v_count)
  );
end $$;

select test_case, passed, details from _test_results order by test_case;

rollback;
