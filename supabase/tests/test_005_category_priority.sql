-- =====================================================================
-- Verification tests for 005_category_priority_urgency.sql
-- Covers: category -> urgency/rank/due mapping, client urgency ignored,
-- broken-glass escalation, list ordering, and audited admin override.
-- Runs inside BEGIN ... ROLLBACK so no test data persists.
-- =====================================================================
begin;

create temp table _test_results_005 (
  test_case text,
  passed boolean,
  details jsonb
) on commit drop;

do $$
declare
  v_room_id int;
  v_student uuid := gen_random_uuid();
  v_ats_all uuid := gen_random_uuid();
  v_manager uuid := gen_random_uuid();
  v_cat int;
  v_ticket bigint;
  v_res jsonb;
  v_due timestamptz;
  v_created timestamptz;
  v_rec record;
  v_failures int := 0;
  v_audit int := 0;
  v_blocked boolean := false;
  v_sorted_bad int := 0;
  v_new_carpentry bigint;
  v_new_electrical bigint;
begin
  select id into v_room_id from rooms where status = 'disponible' order by id limit 1;

  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_student,   'test_s05@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Student 05"}'::jsonb, now(), now()),
    (v_ats_all,   'test_a05@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS 05"}'::jsonb, now(), now()),
    (v_manager,   'test_m05@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Manager 05"}'::jsonb, now(), now());

  update profiles set role = 'etudiant'         where id = v_student;
  update profiles set role = 'ats'              where id = v_ats_all;
  update profiles set role = 'chef_departement' where id = v_manager;

  insert into ats_specializations (user_id, category_id)
  select v_ats_all, id from maintenance_categories
  on conflict do nothing;

  -- Act as the student reporter
  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- 1) Every category maps to the expected urgency/rank/due delay, even
  --    when the client sends a deliberately wrong urgency.
  for v_rec in
    select * from (values
      ('electrical',        'critique', 1,   0),
      ('locks_access',      'critique', 2,   0),
      ('building_plumbing', 'haute',    3,  24),
      ('hvac',              'haute',    4,  24),
      ('lab_sports',        'haute',    5,  24),
      ('audiovisual',       'normale',  6,  72),
      ('it_network',        'normale',  7,  72),
      ('carpentry_glazing', 'faible',   8, 168)
    ) as t(code, urgency, rank, hours)
  loop
    select id into v_cat from maintenance_categories where code = v_rec.code;
    -- Send the opposite urgency on purpose; it must be ignored.
    v_res := report_breakdown(
      v_room_id, 'Test priorité ' || v_rec.code,
      (case when v_rec.urgency = 'faible' then 'critique' else 'faible' end)::urgency_level,
      '{}', v_cat, 'idem-005-' || v_rec.code, false
    );
    v_ticket := (v_res->>'ticket_id')::bigint;

    select created_at, due_at into v_created, v_due from tickets where id = v_ticket;

    if (v_res->>'urgency_code') <> v_rec.urgency
       or (v_res->>'priority_rank')::int <> v_rec.rank
       or v_due <> v_created + make_interval(hours => v_rec.hours) then
      v_failures := v_failures + 1;
      insert into _test_results_005 values (
        '1. mapping ' || v_rec.code,
        false,
        jsonb_build_object('expected', v_rec, 'got', v_res, 'created', v_created, 'due', v_due)
      );
    end if;

    if v_rec.code = 'carpentry_glazing' then
      v_new_carpentry := v_ticket;
    elsif v_rec.code = 'electrical' then
      v_new_electrical := v_ticket;
    end if;
  end loop;

  insert into _test_results_005 values (
    '1. All 8 categories map to expected urgency / rank / due date (client urgency ignored)',
    v_failures = 0,
    jsonb_build_object('failures', v_failures)
  );

  -- 2) Broken glass / safety hazard on carpentry escalates to critique/1/immediate
  select id into v_cat from maintenance_categories where code = 'carpentry_glazing';
  v_res := report_breakdown(
    v_room_id, 'Test vitre cassée', 'faible', '{}', v_cat, 'idem-005-glass', true
  );
  v_ticket := (v_res->>'ticket_id')::bigint;
  select created_at, due_at into v_created, v_due from tickets where id = v_ticket;
  insert into _test_results_005 values (
    '2. Carpenter + broken glass escalates to critique / rank 1 / immediate',
    (v_res->>'urgency_code') = 'critique'
      and (v_res->>'priority_rank')::int = 1
      and v_due = v_created,
    v_res
  );

  -- 3) ATS list is ordered by priority_rank asc, then oldest first
  perform set_config('request.jwt.claims', json_build_object('sub', v_ats_all, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats_all::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select count(*) into v_sorted_bad
  from (
    select priority_rank, created_at,
           lag(priority_rank) over (order by rn) as prev_rank,
           lag(created_at) over (order by rn) as prev_created
    from (
      select *, row_number() over () as rn
      from list_ats_breakdowns()
    ) ordered
  ) w
  where prev_rank is not null
    and (
      priority_rank < prev_rank
      or (priority_rank = prev_rank and created_at < prev_created)
    );

  insert into _test_results_005 values (
    '3. ATS list sorted by priority_rank asc then oldest first',
    v_sorted_bad = 0,
    jsonb_build_object('violations', v_sorted_bad)
  );

  -- 4) Manager can override urgency and the old/new values are audited
  perform set_config('request.jwt.claims', json_build_object('sub', v_manager, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_manager::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_res := override_ticket_urgency(v_new_carpentry, 'haute', 'test override');
  select count(*) into v_audit
  from audit_log
  where action = 'override_urgency'
    and entity = 'ticket'
    and entity_id = v_new_carpentry
    and (reason::jsonb->>'old') = 'faible'
    and (reason::jsonb->>'new') = 'haute';

  insert into _test_results_005 values (
    '4. Admin override allowed and audit_log contains old/new values',
    (v_res->>'changed')::boolean = true
      and (v_res->>'urgency_code') = 'haute'
      and v_audit = 1,
    jsonb_build_object('result', v_res, 'audit_rows', v_audit)
  );

  -- 5) Non-manager cannot override
  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  begin
    perform override_ticket_urgency(v_new_electrical, 'faible');
  exception when others then
    v_blocked := true;
  end;

  insert into _test_results_005 values (
    '5. Regular user cannot override urgency',
    v_blocked,
    jsonb_build_object('blocked', v_blocked)
  );
end $$;

select test_case, passed, details from _test_results_005 order by test_case;

rollback;
