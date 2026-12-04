-- =====================================================================
-- Verification tests for 003_maintenance_categories_and_fair_assignment.sql
-- Covers: 3-fixer cycle, mid-cycle addition, soft delete, no active fixers,
-- idempotent retry, and ATS category scoping (out-of-scope -> null/0 rows).
-- Runs inside BEGIN ... ROLLBACK so no test data persists.
-- =====================================================================
begin;

create temp table _test_results_003 (
  test_case text,
  passed boolean,
  details jsonb
) on commit drop;

do $$
declare
  v_room_id int;
  v_student uuid := gen_random_uuid();
  v_ats_elec uuid := gen_random_uuid();
  v_cat_av int;
  v_cat_empty int;
  v_new_fixer_id int;
  v_del_fixer_id int;
  v_t1 jsonb; v_t2 jsonb; v_t3 jsonb; v_t4 jsonb;
  v_t_add jsonb; v_t_empty jsonb; v_t_retry jsonb; v_t_av jsonb;
  v_cycle1_fixers int[];
  v_cycle2_fixer int;
  v_scoped_count int;
  v_out_of_scope jsonb;
begin
  select id into v_room_id from rooms where status = 'disponible' order by id limit 1;
  select id into v_cat_av from maintenance_categories where code = 'audiovisual';

  insert into maintenance_categories (code, name_fr, name_en)
  values ('test_empty_cat', 'Catégorie Vide Test', 'Test Empty Category')
  returning id into v_cat_empty;

  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_student,  'test_s03@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Student 03"}'::jsonb, now(), now()),
    (v_ats_elec, 'test_a03@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS Spec"}'::jsonb, now(), now());

  update profiles set role = 'etudiant' where id = v_student;
  update profiles set role = 'ats'      where id = v_ats_elec;

  -- Give v_ats_elec specialization ONLY in audiovisual (not electrical or test_empty_cat)
  insert into ats_specializations (user_id, category_id) values (v_ats_elec, v_cat_av);

  -- Reset audiovisual cycle cleanly for this transaction
  delete from fixer_assignment_history where category_id = v_cat_av;
  update maintenance_categories set current_cycle = 1 where id = v_cat_av;

  -- Act as student
  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  -- 1) Category with 3 fixers (audiovisual): 3 reports must hit 3 distinct fixers, 4th starts cycle 2
  v_t1 := report_breakdown(v_room_id, 'Test AV 1', 'normale', '{}', v_cat_av, 'idem-av-1');
  v_t2 := report_breakdown(v_room_id, 'Test AV 2', 'normale', '{}', v_cat_av, 'idem-av-2');
  v_t3 := report_breakdown(v_room_id, 'Test AV 3', 'normale', '{}', v_cat_av, 'idem-av-3');
  v_t4 := report_breakdown(v_room_id, 'Test AV 4', 'normale', '{}', v_cat_av, 'idem-av-4');

  v_cycle1_fixers := array[
    (v_t1->'assignment'->>'fixer_id')::int,
    (v_t2->'assignment'->>'fixer_id')::int,
    (v_t3->'assignment'->>'fixer_id')::int
  ];
  v_cycle2_fixer := (v_t4->'assignment'->>'fixer_id')::int;

  insert into _test_results_003 values (
    '1. 3-fixer cycle fairness + cycle rollover',
    (select count(distinct x) = 3 from unnest(v_cycle1_fixers) x)
      and ((v_t4->'assignment'->>'cycle_number')::int = 2),
    jsonb_build_object('cycle1_fixers', v_cycle1_fixers, 'cycle2_ticket', v_t4->'assignment')
  );

  -- 2) Retry idempotency: repeating same idempotency_key returns same ticket & fixer
  v_t_retry := report_breakdown(v_room_id, 'Test AV 1', 'normale', '{}', v_cat_av, 'idem-av-1');
  insert into _test_results_003 values (
    '2. Idempotent retry per report',
    (v_t_retry->>'idempotent_replay')::boolean = true
      and (v_t_retry->>'ticket_id')::bigint = (v_t1->>'ticket_id')::bigint
      and (v_t_retry->'assignment'->>'fixer_id')::int = (v_t1->'assignment'->>'fixer_id')::int,
    v_t_retry
  );

  -- 3) Fixer added mid-cycle is eligible immediately; soft-deleted fixer is skipped while keeping history
  insert into fixers (category_id, full_name)
  values (v_cat_av, 'Nouveau Tech AV')
  returning id into v_new_fixer_id;

  select id into v_del_fixer_id
    from fixers
   where category_id = v_cat_av and id <> v_cycle2_fixer and id <> v_new_fixer_id
   limit 1;

  update fixers set active = false, deleted_at = now() where id = v_del_fixer_id;

  v_t_add := report_breakdown(v_room_id, 'Test AV mid-cycle add/del', 'haute', '{}', v_cat_av, 'idem-av-5');
  v_t_av  := report_breakdown(v_room_id, 'Test AV mid-cycle remaining', 'haute', '{}', v_cat_av, 'idem-av-6');

  insert into _test_results_003 values (
    '3. Mid-cycle addition eligible + soft-deleted excluded + history kept',
    ((v_t_add->'assignment'->>'fixer_id')::int <> v_del_fixer_id)
      and ((v_t_av->'assignment'->>'fixer_id')::int <> v_del_fixer_id)
      and (
        (v_t_add->'assignment'->>'fixer_id')::int = v_new_fixer_id
        or (v_t_av->'assignment'->>'fixer_id')::int = v_new_fixer_id
      )
      and exists (select 1 from fixer_assignment_history where fixer_id = v_del_fixer_id),
    jsonb_build_object('added_id', v_new_fixer_id, 'deleted_id', v_del_fixer_id, 'r5', v_t_add->'assignment', 'r6', v_t_av->'assignment')
  );

  -- 4) Category with no active fixers stays pending assignment
  v_t_empty := report_breakdown(v_room_id, 'Test empty category', 'normale', '{}', v_cat_empty, 'idem-empty-1');
  insert into _test_results_003 values (
    '4. No active fixers -> pending assignment',
    (v_t_empty->'assignment'->>'assigned')::boolean = false
      and (v_t_empty->'assignment'->>'status') = 'pending_assignment',
    v_t_empty
  );

  -- 5) Server-side ATS scoping: v_ats_elec sees audiovisual, gets 0/null for test_empty_cat
  perform set_config('request.jwt.claims', json_build_object('sub', v_ats_elec, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats_elec::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  select count(*) into v_scoped_count from list_ats_breakdowns(v_cat_empty);
  v_out_of_scope := get_ats_breakdown_detail((v_t_empty->>'ticket_id')::bigint);

  insert into _test_results_003 values (
    '5. ATS category scoping blocks out-of-scope category',
    v_scoped_count = 0 and v_out_of_scope is null,
    jsonb_build_object('out_of_scope_list_count', v_scoped_count, 'out_of_scope_detail', v_out_of_scope)
  );
end $$;

select test_case, passed, details from _test_results_003 order by test_case;

rollback;
