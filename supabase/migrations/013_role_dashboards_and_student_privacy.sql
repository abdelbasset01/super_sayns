-- =====================================================================
-- 013_role_dashboards_and_student_privacy.sql
-- 1. Server-side student & teacher privacy:
--    - Restrict direct reads on bookings for students (`requester_id = auth.uid()`).
--    - Add get_room_busy_slots(room_id) returning only time + status (no names/purposes).
--    - Mask maintenance quote, final_cost, and provider in get_my_breakdowns()
--      for students and teachers; restrict direct reads on tickets/events
--      for students and teachers so costs cannot be queried directly.
-- 2. Role-scoped dashboard RPCs:
--    - get_student_dashboard()
--    - get_teacher_dashboard()
--    - get_department_dashboard()
--    - get_rectorat_dashboard()
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Server-side Student & Teacher Privacy
-- ---------------------------------------------------------------------
drop policy if exists read_all on bookings;
create policy read_all on bookings
  for select to authenticated
  using (requester_id = auth.uid() or my_role() <> 'etudiant');

drop policy if exists read_tickets on tickets;
create policy read_tickets on tickets
  for select to authenticated
  using (
    my_role() in ('chef_departement', 'faculte', 'rectorat')
    or (
      my_role() = 'ats'
      and ats_matches_category(auth.uid(), category_id)
    )
  );

drop policy if exists read_events on ticket_events;
create policy read_events on ticket_events
  for select to authenticated
  using (
    exists (
      select 1 from tickets t
      where t.id = ticket_id
        and (
          my_role() in ('chef_departement', 'faculte', 'rectorat')
          or (
            my_role() = 'ats'
            and ats_matches_category(auth.uid(), t.category_id)
          )
        )
    )
  );

create or replace function get_room_busy_slots(p_room_id int)
returns table (
  id bigint,
  start_at timestamptz,
  end_at timestamptz,
  status booking_status,
  usage usage_type
)
language sql stable security definer set search_path = public as $$
  select b.id, b.start_at, b.end_at, b.status, b.usage
  from bookings b
  where b.room_id = p_room_id
    and b.status in ('en_attente', 'confirmee', 'arbitrage')
    and b.end_at >= now()
  order by b.start_at asc
  limit 12
$$;

create or replace function get_my_breakdowns()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id,
    'ticket_number', t.number,
    'room', t.room_id,
    'room_code', r.code,
    'room_label', r.code || ', ' || b.name || ', ' || case when r.level = 0 then 'RDC' else 'Niveau ' || r.level end,
    'category_id', mc.id,
    'category_name_fr', mc.name_fr,
    'assigned_fixer_name', case when my_role() = 'etudiant' then null else f.full_name end,
    'provider', case when my_role() in ('etudiant', 'enseignant') then null else t.provider end,
    'quote', case when my_role() in ('etudiant', 'enseignant') then null else t.quote end,
    'final_cost', case when my_role() in ('etudiant', 'enseignant') then null else t.final_cost end,
    'planned_start', t.planned_start,
    'planned_end', t.planned_end,
    'description', t.description,
    'urgency', initcap(t.urgency::text),
    'urgency_code', t.urgency,
    'priority_rank', t.priority_rank,
    'due_at', t.due_at,
    'safety_hazard', t.safety_hazard,
    'status', case t.status
      when 'signale' then 'Signalé'
      when 'planifie' then 'Planifié'
      when 'en_cours' then 'En cours'
      when 'resolu' then 'Résolu'
      when 'clos' then 'Clôturé'
    end,
    'progress', t.progress,
    'reporter_id', t.reporter_id,
    'created_at', to_char(t.created_at at time zone 'Africa/Algiers', 'DD/MM/YYYY à HH24:MI'),
    'photo_paths', t.photo_paths,
    'ticket_events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', te.id,
        'status', case te.status
          when 'signale' then 'Signalé'
          when 'planifie' then 'Planifié'
          when 'en_cours' then 'En cours'
          when 'resolu' then 'Résolu'
          when 'clos' then 'Clôturé'
        end,
        'timestamp', to_char(te.created_at at time zone 'Africa/Algiers', 'DD/MM/YYYY, HH24:MI'),
        'note', case
          when my_role() in ('etudiant', 'enseignant') then
            case te.status
              when 'signale' then 'Signalement enregistré'
              when 'planifie' then 'Intervention planifiée'
              when 'en_cours' then 'Intervention en cours'
              when 'resolu' then 'Intervention terminée'
              when 'clos' then 'Ticket clôturé'
            end
          else te.note
        end
      ) order by te.created_at asc)
      from ticket_events te
      where te.ticket_id = t.id
    ), '[]'::jsonb)
  ) order by t.created_at desc), '[]'::jsonb)
  from tickets t
  join rooms r on r.id = t.room_id
  join buildings b on b.id = r.building_id
  left join maintenance_categories mc on mc.id = t.category_id
  left join fixers f on f.id = t.assigned_fixer_id
  where t.reporter_id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- 2. Helper: hours inside Sun-Thu 08:00-20:00 (Africa/Algiers)
-- ---------------------------------------------------------------------
create or replace function booking_week_hours(
  p_start timestamptz,
  p_end timestamptz,
  p_week_start date
) returns numeric
language sql immutable as $$
  select coalesce(sum(
    greatest(
      0,
      extract(epoch from (
        least(p_end, ((p_week_start + d) + time '20:00') at time zone 'Africa/Algiers')
        - greatest(p_start, ((p_week_start + d) + time '08:00') at time zone 'Africa/Algiers')
      )) / 3600.0
    )
  ), 0)
  from generate_series(0, 4) as d
$$;

-- ---------------------------------------------------------------------
-- 3. Student Dashboard (scoped to auth.uid())
-- ---------------------------------------------------------------------
create or replace function get_student_dashboard()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_free_by_building jsonb;
  v_next_bookings jsonb;
  v_open_tickets jsonb;
begin
  if v_uid is null then
    raise exception 'Authentification requise';
  end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.building_name), '[]'::jsonb)
    into v_free_by_building
    from (
      select
        bld.id as building_id,
        bld.name as building_name,
        count(r.id)::int as total_rooms,
        count(r.id) filter (
          where r.status = 'disponible'
            and not exists (
              select 1 from bookings b
              where b.room_id = r.id
                and b.status in ('en_attente', 'confirmee')
                and b.start_at <= now()
                and b.end_at > now()
            )
        )::int as free_now
      from buildings bld
      left join rooms r on r.building_id = bld.id
      group by bld.id, bld.name
    ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    into v_next_bookings
    from (
      select
        b.id,
        r.code as room_code,
        bld.name as building_name,
        b.start_at,
        b.end_at,
        b.purpose,
        b.status,
        b.flagged,
        b.flag_reason
      from bookings b
      join rooms r on r.id = b.room_id
      join buildings bld on bld.id = r.building_id
      where b.requester_id = v_uid
        and b.end_at >= now()
        and b.status in ('en_attente', 'confirmee', 'arbitrage')
      order by b.start_at asc
      limit 3
    ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    into v_open_tickets
    from (
      select
        tk.id,
        tk.number as ticket_number,
        r.code as room_code,
        bld.name as building_name,
        mc.name_fr as category_name_fr,
        tk.urgency,
        tk.status,
        tk.due_at,
        tk.created_at
      from tickets tk
      join rooms r on r.id = tk.room_id
      join buildings bld on bld.id = r.building_id
      left join maintenance_categories mc on mc.id = tk.category_id
      where tk.reporter_id = v_uid
        and tk.status not in ('resolu', 'clos')
      order by tk.created_at desc
    ) t;

  return jsonb_build_object(
    'free_by_building', v_free_by_building,
    'next_bookings', v_next_bookings,
    'open_tickets', v_open_tickets
  );
end $$;

-- ---------------------------------------------------------------------
-- 4. Teacher Dashboard (scoped to auth.uid())
-- ---------------------------------------------------------------------
create or replace function get_teacher_dashboard()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Africa/Algiers')::date;
  v_curr_week date := v_today - extract(dow from v_today)::int;
  v_weekly_hours jsonb;
  v_upcoming jsonb;
  v_pending jsonb;
begin
  if v_uid is null then
    raise exception 'Authentification requise';
  end if;

  -- Last 4 weeks (-3..0) + next 2 weeks (1..2) = 6 weeks
  select coalesce(jsonb_agg(row_to_json(w) order by w.week_start), '[]'::jsonb)
    into v_weekly_hours
    from (
      select
        ws.week_start,
        'Sem. ' || to_char(ws.week_start, 'DD/MM') as label,
        round(coalesce(sum(extract(epoch from (least(b.end_at, ws.week_end_ts) - greatest(b.start_at, ws.week_start_ts))) / 3600.0) filter (where b.usage = 'cours'), 0)::numeric, 1) as cours,
        round(coalesce(sum(extract(epoch from (least(b.end_at, ws.week_end_ts) - greatest(b.start_at, ws.week_start_ts))) / 3600.0) filter (where b.usage = 'examen'), 0)::numeric, 1) as examen,
        round(coalesce(sum(extract(epoch from (least(b.end_at, ws.week_end_ts) - greatest(b.start_at, ws.week_start_ts))) / 3600.0) filter (where b.usage = 'evenement'), 0)::numeric, 1) as evenement,
        round(coalesce(sum(extract(epoch from (least(b.end_at, ws.week_end_ts) - greatest(b.start_at, ws.week_start_ts))) / 3600.0) filter (where b.usage = 'reunion'), 0)::numeric, 1) as reunion,
        round(coalesce(sum(extract(epoch from (least(b.end_at, ws.week_end_ts) - greatest(b.start_at, ws.week_start_ts))) / 3600.0) filter (where b.usage = 'libre'), 0)::numeric, 1) as libre
      from (
        select
          (v_curr_week + (g * 7)) as week_start,
          ((v_curr_week + (g * 7)) + time '00:00') at time zone 'Africa/Algiers' as week_start_ts,
          ((v_curr_week + (g * 7) + 7) + time '00:00') at time zone 'Africa/Algiers' as week_end_ts
        from generate_series(-3, 2) as g
      ) ws
      left join bookings b
        on b.requester_id = v_uid
       and b.status in ('confirmee', 'en_attente', 'arbitrage')
       and b.start_at < ws.week_end_ts
       and b.end_at > ws.week_start_ts
      group by ws.week_start
    ) w;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    into v_upcoming
    from (
      select
        b.id,
        r.code as room_code,
        bld.name as building_name,
        b.start_at,
        b.end_at,
        b.purpose,
        b.usage,
        b.status,
        b.flagged,
        b.flag_reason
      from bookings b
      join rooms r on r.id = b.room_id
      join buildings bld on bld.id = r.building_id
      where b.requester_id = v_uid
        and b.end_at >= (v_today + time '00:00') at time zone 'Africa/Algiers'
        and b.status in ('confirmee', 'en_attente', 'arbitrage')
      order by b.start_at asc
      limit 10
    ) t;

  select coalesce(jsonb_agg(row_to_json(t)), '[]'::jsonb)
    into v_pending
    from (
      select
        b.id,
        r.code as room_code,
        bld.name as building_name,
        b.start_at,
        b.end_at,
        b.purpose,
        b.usage,
        b.status
      from bookings b
      join rooms r on r.id = b.room_id
      join buildings bld on bld.id = r.building_id
      where b.requester_id = v_uid
        and b.status in ('en_attente', 'arbitrage')
      order by b.start_at asc
    ) t;

  return jsonb_build_object(
    'weekly_hours', v_weekly_hours,
    'upcoming_bookings', v_upcoming,
    'pending_requests', v_pending
  );
end $$;

-- ---------------------------------------------------------------------
-- 5. Department Head Dashboard (scoped to my_entity_id())
-- ---------------------------------------------------------------------
create or replace function get_department_dashboard()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_role app_role := my_role();
  v_entity_id int := my_entity_id();
  v_today date := (now() at time zone 'Africa/Algiers')::date;
  v_week_start date := v_today - extract(dow from v_today)::int;
  v_week_start_ts timestamptz := (v_week_start + time '00:00') at time zone 'Africa/Algiers';
  v_week_end_ts timestamptz := ((v_week_start + 5) + time '00:00') at time zone 'Africa/Algiers';
  v_room_occupancy jsonb;
  v_pending_count int := 0;
  v_arbitrages jsonb;
  v_maintenance jsonb;
begin
  if v_role not in ('chef_departement', 'rectorat') then
    raise exception 'Accès refusé';
  end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.occupancy_pct desc, t.room_code asc), '[]'::jsonb)
    into v_room_occupancy
    from (
      select
        r.id as room_id,
        r.code as room_code,
        bld.name as building_name,
        round(
          coalesce(
            sum(booking_week_hours(b.start_at, b.end_at, v_week_start))
              filter (where b.status = 'confirmee' and b.start_at < v_week_end_ts and b.end_at > v_week_start_ts),
            0
          )::numeric,
          1
        ) as booked_hours,
        60 as capacity_hours,
        round(
          (
            coalesce(
              sum(booking_week_hours(b.start_at, b.end_at, v_week_start))
                filter (where b.status = 'confirmee' and b.start_at < v_week_end_ts and b.end_at > v_week_start_ts),
              0
            ) / 60.0 * 100.0
          )::numeric,
          1
        ) as occupancy_pct
      from rooms r
      join buildings bld on bld.id = r.building_id
      left join bookings b on b.room_id = r.id
      where v_entity_id is null or r.entity_id = v_entity_id
      group by r.id, r.code, bld.name
    ) t;

  select count(*)::int
    into v_pending_count
    from bookings b
    join rooms r on r.id = b.room_id
   where b.status = 'en_attente'
     and (v_entity_id is null or r.entity_id = v_entity_id);

  select coalesce(jsonb_agg(row_to_json(a) order by a.priority_rank, a.created_at), '[]'::jsonb)
    into v_arbitrages
    from (
      select
        booking_id,
        room_code,
        building_name,
        usage,
        priority_rank,
        requester_name,
        displaced_owner_name,
        displaced_usage,
        start_at,
        end_at,
        created_at
      from list_arbitrages()
      where is_inter_department = false
        and (v_entity_id is null or room_entity_id = v_entity_id)
    ) a;

  select coalesce(jsonb_agg(row_to_json(m) order by m.code), '[]'::jsonb)
    into v_maintenance
    from (
      select
        r.id,
        r.code,
        bld.name as building_name,
        r.level,
        r.type
      from rooms r
      join buildings bld on bld.id = r.building_id
      where r.status = 'maintenance'
        and (v_entity_id is null or r.entity_id = v_entity_id)
    ) m;

  return jsonb_build_object(
    'room_occupancy', v_room_occupancy,
    'pending_count', v_pending_count,
    'arbitrages', v_arbitrages,
    'maintenance_rooms', v_maintenance
  );
end $$;

-- ---------------------------------------------------------------------
-- 6. Rectorat Dashboard (global across all faculties)
-- ---------------------------------------------------------------------
create or replace function get_rectorat_dashboard()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_role app_role := my_role();
  v_today date := (now() at time zone 'Africa/Algiers')::date;
  v_week_start date := v_today - extract(dow from v_today)::int;
  v_week_start_ts timestamptz := (v_week_start + time '00:00') at time zone 'Africa/Algiers';
  v_week_end_ts timestamptz := ((v_week_start + 5) + time '00:00') at time zone 'Africa/Algiers';
  v_faculty_occupancy jsonb;
  v_peak_hours jsonb;
  v_maintenance jsonb;
  v_arbitrages jsonb;
begin
  if v_role <> 'rectorat' then
    raise exception 'Accès refusé';
  end if;

  select coalesce(jsonb_agg(row_to_json(f) order by f.faculty_name), '[]'::jsonb)
    into v_faculty_occupancy
    from (
      select
        e.id as faculty_id,
        e.name as faculty_name,
        count(distinct r.id)::int as room_count,
        (count(distinct r.id) * 60)::int as capacity_hours,
        round(
          coalesce(
            sum(booking_week_hours(b.start_at, b.end_at, v_week_start))
              filter (where b.status = 'confirmee' and b.start_at < v_week_end_ts and b.end_at > v_week_start_ts),
            0
          )::numeric,
          1
        ) as booked_hours,
        case
          when count(distinct r.id) = 0 then 0
          else round(
            (
              coalesce(
                sum(booking_week_hours(b.start_at, b.end_at, v_week_start))
                  filter (where b.status = 'confirmee' and b.start_at < v_week_end_ts and b.end_at > v_week_start_ts),
                0
              ) / (count(distinct r.id) * 60.0) * 100.0
            )::numeric,
            1
          )
        end as occupancy_pct
      from entities e
      left join buildings bld on bld.faculty_id = e.id
      left join rooms r on r.building_id = bld.id
      left join bookings b on b.room_id = r.id
      where e.kind = 'faculte'
      group by e.id, e.name
    ) f;

  select coalesce(jsonb_agg(row_to_json(p) order by p.hour_num), '[]'::jsonb)
    into v_peak_hours
    from (
      select
        h as hour_num,
        lpad(h::text, 2, '0') || 'h' as label,
        count(b.id)::int as bookings_count
      from generate_series(8, 19) as h
      left join bookings b
        on b.status = 'confirmee'
       and extract(dow from (b.start_at at time zone 'Africa/Algiers'))::int between 0 and 4
       and extract(hour from (b.start_at at time zone 'Africa/Algiers'))::int <= h
       and extract(hour from (b.end_at at time zone 'Africa/Algiers' - interval '1 second'))::int >= h
      group by h
    ) p;

  select coalesce(jsonb_agg(row_to_json(m) order by m.code), '[]'::jsonb)
    into v_maintenance
    from (
      select
        r.id,
        r.code,
        bld.name as building_name,
        r.level,
        r.type,
        coalesce(fac.name, e.name, 'Non affectée') as entity_name
      from rooms r
      join buildings bld on bld.id = r.building_id
      left join entities fac on fac.id = bld.faculty_id
      left join entities e on e.id = r.entity_id
      where r.status = 'maintenance'
    ) m;

  select coalesce(jsonb_agg(row_to_json(a) order by a.priority_rank, a.created_at), '[]'::jsonb)
    into v_arbitrages
    from (
      select
        booking_id,
        room_code,
        building_name,
        usage,
        priority_rank,
        requester_name,
        requester_entity_name,
        displaced_owner_name,
        displaced_entity_name,
        displaced_usage,
        start_at,
        end_at,
        created_at
      from list_arbitrages()
    ) a;

  return jsonb_build_object(
    'faculty_occupancy', v_faculty_occupancy,
    'peak_hours', v_peak_hours,
    'maintenance_rooms', v_maintenance,
    'arbitrages', v_arbitrages
  );
end $$;

revoke execute on function
  get_room_busy_slots(int),
  get_student_dashboard(),
  get_teacher_dashboard(),
  get_department_dashboard(),
  get_rectorat_dashboard()
from public, anon;

grant execute on function
  get_room_busy_slots(int),
  get_my_breakdowns(),
  get_student_dashboard(),
  get_teacher_dashboard(),
  get_department_dashboard(),
  get_rectorat_dashboard()
to authenticated;
