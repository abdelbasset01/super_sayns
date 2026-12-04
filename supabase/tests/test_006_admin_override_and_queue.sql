-- =====================================================================
-- Verification tests for 006_admin_override_and_ticket_queue.sql
-- Covers: admin-only override (ATS & regular users blocked), priority_rank
-- sync on override, audit_log payload, and admin + ATS sorted queue.
-- Runs inside BEGIN ... ROLLBACK so no test data persists.
-- =====================================================================
begin;

create temp table _test_results_006 (
  test_case text,
  passed boolean,
  details jsonb
) on commit drop;

do $$
declare
  v_room_id int;
  v_student uuid := gen_random_uuid();
  v_ats uuid := gen_random_uuid();
  v_chef uuid := gen_random_uuid();
  v_rectorat uuid := gen_random_uuid();
  v_cat_carpentry int;
  v_cat_electrical int;
  v_ticket_carpentry bigint;
  v_ticket_electrical bigint;
  v_res jsonb;
  v_ats_blocked boolean := false;
  v_student_blocked boolean := false;
  v_rank_after int;
  v_urg_after urgency_level;
  v_audit_row record;
  v_admin_count int;
  v_sorted_bad int;
begin
  select id into v_room_id from rooms where status = 'disponible' order by id limit 1;
  select id into v_cat_carpentry from maintenance_categories where code = 'carpentry_glazing';
  select id into v_cat_electrical from maintenance_categories where code = 'electrical';

  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_student,  'test_s06@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Student 06"}'::jsonb, now(), now()),
    (v_ats,      'test_a06@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS 06"}'::jsonb, now(), now()),
    (v_chef,     'test_c06@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Chef 06"}'::jsonb, now(), now()),
    (v_rectorat, 'test_r06@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Rectorat 06"}'::jsonb, now(), now());

  update profiles set role = 'etudiant'         where id = v_student;
  update profiles set role = 'ats'              where id = v_ats;
  update profiles set role = 'chef_departement' where id = v_chef;
  update profiles set role = 'rectorat'         where id = v_rectorat;

  insert into ats_specializations (user_id, category_id)
  values (v_ats, v_cat_carpentry)
  on conflict do nothing;

  -- Student creates tickets (client urgency intentionally ignored)
  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_res := report_breakdown(v_room_id, 'Test 006 menuiserie', 'critique', '{}', v_cat_carpentry, 'idem-006-carp', false);
  v_ticket_carpentry := (v_res->>'ticket_id')::bigint;

  v_res := report_breakdown(v_room_id, 'Test 006 électricité', 'faible', '{}', v_cat_electrical, 'idem-006-elec', false);
  v_ticket_electrical := (v_res->>'ticket_id')::bigint;

  -- 1) Student cannot override urgency
  begin
    perform override_ticket_urgency(v_ticket_carpentry, 'critique', 'student attempt');
  exception when others then
    v_student_blocked := true;
  end;

  insert into _test_results_006 values (
    '1. Regular user cannot override urgency',
    v_student_blocked,
    jsonb_build_object('blocked', v_student_blocked)
  );

  -- 2) ATS agent cannot override urgency (admin-only)
  perform set_config('request.jwt.claims', json_build_object('sub', v_ats, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  begin
    perform override_ticket_urgency(v_ticket_carpentry, 'critique', 'ats attempt');
  exception when others then
    v_ats_blocked := true;
  end;

  -- Even a direct SQL update by ATS must have urgency/rank reverted by trigger
  update tickets set urgency = 'critique', priority_rank = 1 where id = v_ticket_carpentry;
  select urgency, priority_rank into v_urg_after, v_rank_after from tickets where id = v_ticket_carpentry;

  insert into _test_results_006 values (
    '2. ATS agent blocked from overriding urgency via RPC and direct update',
    v_ats_blocked and v_urg_after = 'faible' and v_rank_after = 8,
    jsonb_build_object('rpc_blocked', v_ats_blocked, 'urgency_after', v_urg_after, 'rank_after', v_rank_after)
  );

  -- 3) Admin (chef_departement) overrides urgency -> priority_rank synced & audited
  perform set_config('request.jwt.claims', json_build_object('sub', v_chef, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_chef::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_res := override_ticket_urgency(v_ticket_carpentry, 'critique', 'porte bloquée sur couloir');

  select actor, created_at, reason::jsonb as payload
    into v_audit_row
    from audit_log
   where action = 'override_urgency'
     and entity = 'ticket'
     and entity_id = v_ticket_carpentry
   order by id desc
   limit 1;

  insert into _test_results_006 values (
    '3. Admin override updates urgency + priority_rank and logs who/when/old/new',
    (v_res->>'changed')::boolean = true
      and (v_res->>'urgency_code') = 'critique'
      and (v_res->>'priority_rank')::int = 1
      and v_audit_row.actor = v_chef
      and v_audit_row.created_at is not null
      and (v_audit_row.payload->>'old') = 'faible'
      and (v_audit_row.payload->>'new') = 'critique'
      and (v_audit_row.payload->>'old_rank')::int = 8
      and (v_audit_row.payload->>'new_rank')::int = 1,
    jsonb_build_object('res', v_res, 'audit_actor', v_audit_row.actor, 'audit_payload', v_audit_row.payload)
  );

  -- 4) Rectorat can list all tickets sorted by priority_rank asc, oldest first
  perform set_config('request.jwt.claims', json_build_object('sub', v_rectorat, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_rectorat::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select count(*) into v_admin_count
    from list_ats_breakdowns()
   where ticket_id in (v_ticket_carpentry, v_ticket_electrical);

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

  insert into _test_results_006 values (
    '4. Admin sees full ticket queue sorted by priority_rank asc then oldest first',
    v_admin_count = 2 and v_sorted_bad = 0,
    jsonb_build_object('admin_count', v_admin_count, 'sort_violations', v_sorted_bad)
  );
end $$;

select test_case, passed, details from _test_results_006 order by test_case;

rollback;
