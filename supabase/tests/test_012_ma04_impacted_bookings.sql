-- =====================================================================
-- Verification tests for 012_ma04_flagged_booking_alternatives.sql (MA-04)
-- Covers:
--   1. Scheduling an intervention puts the room into 'maintenance'.
--   2. Overlapping confirmed bookings are flagged (flagged = true,
--      flag_reason set), impacted requester receives a notification
--      mentioning alternatives, and get_booking_alternatives() returns
--      compatible rooms for that booking.
-- Runs inside BEGIN ... ROLLBACK so no test data persists.
-- =====================================================================
begin;

create temp table _test_results_012 (
  test_case text,
  passed boolean,
  details jsonb
) on commit drop;

do $$
declare
  v_room_id int;
  v_teacher uuid := gen_random_uuid();
  v_student uuid := gen_random_uuid();
  v_ats uuid := gen_random_uuid();
  v_cat_hvac int;
  v_booking_id bigint;
  v_slot_start timestamptz := now() + interval '2 days';
  v_slot_end timestamptz := now() + interval '2 days 2 hours';
  v_rep jsonb;
  v_ticket bigint;
  v_plan jsonb;
  v_flagged boolean;
  v_reason text;
  v_room_status room_status;
  v_notif_body text;
  v_alts jsonb;
begin
  select id into v_room_id
    from rooms
   where status = 'disponible'
   order by capacity_nominal asc, id asc
   limit 1;

  select id into v_cat_hvac from maintenance_categories where code = 'hvac';

  insert into auth.users (id, email, aud, role, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values
    (v_teacher, 'test_t12@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Teacher 12"}'::jsonb, now(), now()),
    (v_student, 'test_s12@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"Student 12"}'::jsonb, now(), now()),
    (v_ats,     'test_a12@demo.dz', 'authenticated', 'authenticated', '{}'::jsonb, '{"full_name":"ATS 12"}'::jsonb, now(), now());

  update profiles set role = 'enseignant' where id = v_teacher;
  update profiles set role = 'etudiant'   where id = v_student;
  update profiles set role = 'ats'        where id = v_ats;
  insert into ats_specializations (user_id, category_id) values (v_ats, v_cat_hvac);

  insert into bookings (room_id, requester_id, start_at, end_at, purpose, usage, headcount, status)
  values (v_room_id, v_teacher, v_slot_start, v_slot_end, 'Cours test MA-04', 'cours', 10, 'confirmee')
  returning id into v_booking_id;

  perform set_config('request.jwt.claims', json_build_object('sub', v_student, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_student::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_rep := report_breakdown(v_room_id, 'Climatisation en panne test MA-04', 'faible', '{}', v_cat_hvac, 'idem-012-1', false);
  v_ticket := (v_rep->>'ticket_id')::bigint;

  perform set_config('request.jwt.claims', json_build_object('sub', v_ats, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_ats::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_plan := plan_intervention(
    v_ticket,
    v_slot_start - interval '30 minutes',
    v_slot_end + interval '30 minutes',
    'Maintenance interne ATS',
    null
  );

  select status into v_room_status from rooms where id = v_room_id;
  select flagged, flag_reason into v_flagged, v_reason from bookings where id = v_booking_id;
  select body into v_notif_body
    from notifications
   where user_id = v_teacher
     and booking_id = v_booking_id
     and ticket_id = v_ticket
   order by id desc
   limit 1;

  perform set_config('request.jwt.claims', json_build_object('sub', v_teacher, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_teacher::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);

  v_alts := get_booking_alternatives(v_booking_id);

  insert into _test_results_012 values (
    '1. MA-04 sets room maintenance, flags overlapping booking, notifies requester, returns alternatives',
    v_room_status = 'maintenance'
      and v_flagged = true
      and v_reason like 'Salle en maintenance%'
      and v_notif_body is not null
      and jsonb_array_length(v_plan->'impacted') >= 1
      and jsonb_array_length(v_alts) >= 1,
    jsonb_build_object(
      'room_status', v_room_status,
      'flagged', v_flagged,
      'flag_reason', v_reason,
      'notif_body', v_notif_body,
      'alts_count', jsonb_array_length(v_alts)
    )
  );
end $$;

select test_case, passed, details from _test_results_012 order by test_case;

rollback;
