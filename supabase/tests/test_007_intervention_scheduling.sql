-- =====================================================================
-- Verification tests for 007_intervention_scheduling.sql (MA-01 & MA-02)
-- Covers:
--   MA-01: Breakdown report returns ticket number + creates receipt notification
--   MA-02: ATS schedules intervention (date, internal/external provider, quote),
--          ticket becomes 'planifie', and reporter receives notification
--   Auth/Validation: non-ATS blocked, out-of-scope ATS blocked, invalid dates/quote rejected
-- Runs inside BEGIN ... ROLLBACK so no test data persists.
-- =====================================================================
begin;

create temp table _test_results_007 (
  test_case text,
  passed boolean,
  details jsonb
) on commit drop;

do $$
declare
  v_room_id int;
  v_student uuid := gen_random_uuid();
  v_ats uuid := gen_random_uuid();
  v_ats_other uuid := gen_random_uuid();
  v_cat_elec int;
  v_cat_hvac int;
  v_rep jsonb;
  v_ticket bigint;
  v_number text;
  v_receipt_notifs int;
  v_plan jsonb;
  v_status ticket_status;
  v_provider text;
  v_quote numeric;
  v_plan_notifs int;
  v_non_ats_blocked boolean := false;
  v_out_scope_blocked boolean := false;
  v_bad_dates_blocked boolean := false;
  v_detail jsonb;
begin
  select id into v_room_id from rooms where status = 'disponible' order by id limit 1;
  select id into v_cat_elec from maintenance_categories where code = 'electrical';
  select id into v_cat_hvac from maintenance_categories where code = 'hvac';

  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_student,   'test_s07@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Student 07"}'::jsonb, now(), now()),
    (v_ats,       'test_a07@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS 07"}'::jsonb, now(), now()),
    (v_ats_other, 'test_o07@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS Other 07"}'::jsonb, now(), now());

  update profiles set role = 'etudiant' where id = v_student;
  update profiles set role = 'ats'      where id = v_ats;
  update profiles set role = 'ats'      where id = v_ats_other;

  insert into ats_specializations (user_id, category_id) values
    (v_ats, v_cat_elec),
    (v_ats_other, v_cat_hvac)
  on conflict do nothing;

  -- MA-01: Student reports breakdown
  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_rep := report_breakdown(v_room_id, 'Coupure tableau électrique test MA-01', 'faible', array['breakdowns/test.jpg'], v_cat_elec, 'idem-007-1', false);
  v_ticket := (v_rep->>'ticket_id')::bigint;
  v_number := v_rep->>'number';

  select count(*) into v_receipt_notifs
    from notifications
   where user_id = v_student
     and ticket_id = v_ticket
     and title = 'Signalement reçu : ' || v_number;

  insert into _test_results_007 values (
    '1. MA-01 report returns ticket number and creates receipt notification',
    v_number like 'T-%' and v_receipt_notifs = 1,
    jsonb_build_object('number', v_number, 'receipt_notifs', v_receipt_notifs)
  );

  -- Student cannot schedule intervention
  begin
    perform plan_intervention(v_ticket, now() + interval '1 day', now() + interval '1 day 2 hours', 'Maintenance interne ATS', 0);
  exception when others then
    v_non_ats_blocked := true;
  end;

  insert into _test_results_007 values (
    '2. MA-02 non-ATS user cannot schedule intervention',
    v_non_ats_blocked,
    jsonb_build_object('blocked', v_non_ats_blocked)
  );

  -- Out-of-scope ATS cannot schedule
  perform set_config('request.jwt.claims', json_build_object('sub', v_ats_other, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats_other::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  begin
    perform plan_intervention(v_ticket, now() + interval '1 day', now() + interval '1 day 2 hours', 'Maintenance interne ATS', 0);
  exception when others then
    v_out_scope_blocked := true;
  end;

  insert into _test_results_007 values (
    '3. MA-02 out-of-scope ATS cannot schedule intervention',
    v_out_scope_blocked,
    jsonb_build_object('blocked', v_out_scope_blocked)
  );

  -- Authorized ATS schedules with invalid range -> rejected
  perform set_config('request.jwt.claims', json_build_object('sub', v_ats, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  begin
    perform plan_intervention(v_ticket, now() + interval '2 days', now() + interval '1 day', 'Sté ÉlecPlus', 12000);
  exception when others then
    v_bad_dates_blocked := true;
  end;

  insert into _test_results_007 values (
    '4. MA-02 invalid end <= start rejected',
    v_bad_dates_blocked,
    jsonb_build_object('blocked', v_bad_dates_blocked)
  );

  -- Authorized ATS schedules validly -> ticket becomes 'planifie' and reporter is notified
  v_plan := plan_intervention(
    v_ticket,
    now() + interval '1 day',
    now() + interval '1 day 3 hours',
    'Sté ÉlecPlus',
    18500
  );

  select status, provider, quote
    into v_status, v_provider, v_quote
    from tickets
   where id = v_ticket;

  select count(*) into v_plan_notifs
    from notifications
   where user_id = v_student
     and ticket_id = v_ticket
     and title = 'Intervention planifiée : ' || v_number;

  v_detail := get_ats_breakdown_detail(v_ticket);

  insert into _test_results_007 values (
    '5. MA-02 scheduling sets status planifie, stores provider/quote/dates, notifies reporter',
    v_status = 'planifie'
      and v_provider = 'Sté ÉlecPlus'
      and v_quote = 18500
      and v_plan_notifs = 1
      and (v_detail->>'provider') = 'Sté ÉlecPlus'
      and (v_detail->>'quote')::numeric = 18500,
    jsonb_build_object('status', v_status, 'provider', v_provider, 'quote', v_quote, 'notifs', v_plan_notifs)
  );
end $$;

select test_case, passed, details from _test_results_007 order by test_case;

rollback;
