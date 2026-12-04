-- =====================================================================
-- Verification tests for 008_fix_ats_visibility_and_specializations.sql
-- Covers:
--   1. Student reporting a category outside the old 4 categories
--      (e.g. carpentry_glazing, building_plumbing) notifies generalist ATS
--      (0 explicit specializations) AND appears in list_ats_breakdowns().
--   2. Specialized ATS (explicit rows in ats_specializations) remains
--      strictly scoped to their configured categories.
-- Runs inside BEGIN ... ROLLBACK so no test data persists.
-- =====================================================================
begin;

create temp table _test_results_008 (
  test_case text,
  passed boolean,
  details jsonb
) on commit drop;

do $$
declare
  v_room_id int;
  v_student uuid := gen_random_uuid();
  v_ats_generalist uuid := gen_random_uuid();
  v_ats_scoped uuid := gen_random_uuid();
  v_cat_carpentry int;
  v_cat_electrical int;
  v_rep jsonb;
  v_ticket bigint;
  v_gen_notifs int;
  v_scoped_notifs int;
  v_gen_count int;
  v_scoped_count int;
begin
  select id into v_room_id from rooms where status = 'disponible' order by id limit 1;
  select id into v_cat_carpentry from maintenance_categories where code = 'carpentry_glazing';
  select id into v_cat_electrical from maintenance_categories where code = 'electrical';

  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_student,        'test_s08@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Student 08"}'::jsonb, now(), now()),
    (v_ats_generalist, 'test_g08@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS Gen 08"}'::jsonb, now(), now()),
    (v_ats_scoped,     'test_a08@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS Scoped 08"}'::jsonb, now(), now());

  update profiles set role = 'etudiant' where id = v_student;
  update profiles set role = 'ats'      where id in (v_ats_generalist, v_ats_scoped);

  -- v_ats_generalist intentionally has 0 rows in ats_specializations.
  -- v_ats_scoped is restricted to electrical only.
  insert into ats_specializations (user_id, category_id)
  values (v_ats_scoped, v_cat_electrical);

  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_rep := report_breakdown(v_room_id, 'Fenêtre cassée test 008', 'faible', '{}', v_cat_carpentry, 'idem-008-carp', true);
  v_ticket := (v_rep->>'ticket_id')::bigint;

  select count(*) into v_gen_notifs
    from notifications where user_id = v_ats_generalist and ticket_id = v_ticket;

  select count(*) into v_scoped_notifs
    from notifications where user_id = v_ats_scoped and ticket_id = v_ticket;

  perform set_config('request.jwt.claims', json_build_object('sub', v_ats_generalist, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats_generalist::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  select count(*) into v_gen_count from list_ats_breakdowns() where ticket_id = v_ticket;

  perform set_config('request.jwt.claims', json_build_object('sub', v_ats_scoped, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats_scoped::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  select count(*) into v_scoped_count from list_ats_breakdowns() where ticket_id = v_ticket;

  insert into _test_results_008 values (
    '1. Generalist ATS receives & sees carpentry ticket; electrical-only ATS stays scoped',
    v_gen_notifs = 1 and v_gen_count = 1 and v_scoped_notifs = 0 and v_scoped_count = 0,
    jsonb_build_object(
      'gen_notifs', v_gen_notifs,
      'gen_count', v_gen_count,
      'scoped_notifs', v_scoped_notifs,
      'scoped_count', v_scoped_count
    )
  );
end $$;

select test_case, passed, details from _test_results_008 order by test_case;

rollback;
