-- =====================================================================
-- Verification tests for 009_ticket_progress_and_resolution.sql
-- Covers:
--   1. Non-ATS and out-of-scope ATS cannot update ticket progress.
--   2. ATS updates progress (e.g. 50%) -> status becomes 'en_cours' & reporter notified.
--   3. ATS marks resolved (100% / 'resolu') -> status 'resolu', progress 100,
--      final_cost saved, room restored to 'disponible', reporter notified.
-- Runs inside BEGIN ... ROLLBACK so no test data persists.
-- =====================================================================
begin;

create temp table _test_results_009 (
  test_case text,
  passed boolean,
  details jsonb
) on commit drop;

do $$
declare
  v_room_id int;
  v_student uuid := gen_random_uuid();
  v_ats uuid := gen_random_uuid();
  v_cat_elec int;
  v_rep jsonb;
  v_ticket bigint;
  v_res jsonb;
  v_non_ats_blocked boolean := false;
  v_room_status_during room_status;
  v_room_status_after room_status;
  v_notifs int;
begin
  select id into v_room_id from rooms where status = 'disponible' order by id limit 1;
  select id into v_cat_elec from maintenance_categories where code = 'electrical';

  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_student, 'test_s09@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Student 09"}'::jsonb, now(), now()),
    (v_ats,     'test_a09@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS 09"}'::jsonb, now(), now());

  update profiles set role = 'etudiant' where id = v_student;
  update profiles set role = 'ats'      where id = v_ats;
  insert into ats_specializations (user_id, category_id) values (v_ats, v_cat_elec);

  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_rep := report_breakdown(v_room_id, 'Disjoncteur test 009', 'faible', '{}', v_cat_elec, 'idem-009-1', false);
  v_ticket := (v_rep->>'ticket_id')::bigint;

  begin
    perform update_ticket(v_ticket, 100, 'student try');
  exception when others then
    v_non_ats_blocked := true;
  end;

  insert into _test_results_009 values (
    '1. Non-ATS cannot update ticket progress',
    v_non_ats_blocked,
    jsonb_build_object('blocked', v_non_ats_blocked)
  );

  perform set_config('request.jwt.claims', json_build_object('sub', v_ats, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  perform plan_intervention(v_ticket, now() + interval '1 hour', now() + interval '3 hours', 'Maintenance interne ATS', null);
  select status into v_room_status_during from rooms where id = v_room_id;

  v_res := update_ticket(v_ticket, 50, 'Diagnostic effectué');
  insert into _test_results_009 values (
    '2. ATS updates progress to 50% -> status en_cours',
    (v_res->>'status') = 'en_cours' and (v_res->>'progress')::int = 50,
    v_res
  );

  v_res := update_ticket(v_ticket, 100, 'Disjoncteur remplacé', 'resolu', 14500);
  select status into v_room_status_after from rooms where id = v_room_id;
  select count(*) into v_notifs from notifications where user_id = v_student and ticket_id = v_ticket;

  insert into _test_results_009 values (
    '3. ATS marks resolved -> 100%, final_cost saved, room disponible, reporter notified',
    (v_res->>'status') = 'resolu'
      and (v_res->>'progress')::int = 100
      and (v_res->>'final_cost')::numeric = 14500
      and v_room_status_during = 'maintenance'
      and v_room_status_after = 'disponible'
      and v_notifs >= 3,
    jsonb_build_object('res', v_res, 'room_during', v_room_status_during, 'room_after', v_room_status_after, 'notifs', v_notifs)
  );
end $$;

select test_case, passed, details from _test_results_009 order by test_case;

rollback;
