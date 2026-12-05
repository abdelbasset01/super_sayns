-- =====================================================================
-- 014_role_page_guards.sql
-- Explicit server-side (HTTP 403) guards for the management queues.
--
-- The frontend hides forbidden pages and redirects forbidden URLs. This
-- migration makes the same restriction authoritative on the API: a role
-- that is not assigned to the validation/arbitration queues receives
-- "Accès refusé" instead of an empty list.
--
-- MVP page assignment:
--   list_pending_requests : chef_departement, faculte, rectorat
--   list_arbitrages       : chef_departement, faculte, rectorat
-- Students, teachers and ATS (maintenance-only scope) are denied both.
-- =====================================================================

create or replace function public.list_pending_requests()
returns table (
  booking_id bigint,
  status booking_status,
  usage usage_type,
  priority_rank int,
  requester_id uuid,
  requester_name text,
  requester_role app_role,
  room_id int,
  room_code text,
  building_name text,
  start_at timestamptz,
  end_at timestamptz,
  purpose text,
  headcount int,
  equipment text[],
  created_at timestamptz,
  displaced_booking_id bigint,
  displaced_owner_name text,
  displaced_usage usage_type,
  displaced_start_at timestamptz,
  displaced_end_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  if my_role() not in ('chef_departement', 'faculte', 'rectorat') then
    raise exception 'Accès refusé';
  end if;

  return query
  with caller as (
    select id, role, entity_id
      from profiles
     where id = auth.uid()
  )
  select
    b.id as booking_id,
    b.status,
    b.usage,
    pr.rank as priority_rank,
    b.requester_id,
    req.full_name as requester_name,
    req.role as requester_role,
    b.room_id,
    r.code as room_code,
    bld.name as building_name,
    b.start_at,
    b.end_at,
    b.purpose,
    b.headcount,
    b.equipment,
    b.created_at,
    disp.id as displaced_booking_id,
    disp_req.full_name as displaced_owner_name,
    disp.usage as displaced_usage,
    disp.start_at as displaced_start_at,
    disp.end_at as displaced_end_at
  from bookings b
  join priority_rules pr on pr.usage = b.usage
  join profiles req on req.id = b.requester_id
  join rooms r on r.id = b.room_id
  join buildings bld on bld.id = r.building_id
  left join entities room_ent on room_ent.id = r.entity_id
  cross join caller c
  left join bookings disp on disp.id = b.displaces_id
  left join profiles disp_req on disp_req.id = disp.requester_id
  where b.status = 'en_attente'
    and (
      c.role = 'rectorat'
      or (c.role = 'chef_departement' and r.entity_id = c.entity_id)
      or (c.role = 'ats' and room_ent.kind in ('faculte', 'administration'))
      or (c.role = 'faculte' and bld.faculty_id = c.entity_id and room_ent.kind in ('faculte', 'administration'))
    )
  order by pr.rank asc, b.created_at asc;
end $$;

grant execute on function public.list_pending_requests() to authenticated;

create or replace function public.list_arbitrages()
returns table (
  booking_id bigint,
  status booking_status,
  usage usage_type,
  priority_rank int,
  requester_id uuid,
  requester_name text,
  requester_role app_role,
  requester_entity_id int,
  requester_entity_name text,
  room_id int,
  room_code text,
  building_name text,
  room_entity_id int,
  room_entity_name text,
  room_entity_kind text,
  is_inter_department boolean,
  start_at timestamptz,
  end_at timestamptz,
  purpose text,
  headcount int,
  equipment text[],
  created_at timestamptz,
  displaced_booking_id bigint,
  displaced_owner_name text,
  displaced_owner_role app_role,
  displaced_entity_id int,
  displaced_entity_name text,
  displaced_usage usage_type,
  displaced_priority_rank int,
  displaced_purpose text,
  displaced_headcount int,
  displaced_status booking_status,
  displaced_start_at timestamptz,
  displaced_end_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  if my_role() not in ('chef_departement', 'faculte', 'rectorat') then
    raise exception 'Accès refusé';
  end if;

  return query
  with caller as (
    select id, role, entity_id
      from profiles
     where id = auth.uid()
  )
  select
    b.id as booking_id,
    b.status,
    b.usage,
    pr.rank as priority_rank,
    b.requester_id,
    req.full_name as requester_name,
    req.role as requester_role,
    req.entity_id as requester_entity_id,
    req_ent.name as requester_entity_name,
    b.room_id,
    r.code as room_code,
    bld.name as building_name,
    r.entity_id as room_entity_id,
    room_ent.name as room_entity_name,
    room_ent.kind as room_entity_kind,
    (disp.id is not null and req.entity_id is distinct from disp_req.entity_id) as is_inter_department,
    b.start_at,
    b.end_at,
    b.purpose,
    b.headcount,
    b.equipment,
    b.created_at,
    disp.id as displaced_booking_id,
    disp_req.full_name as displaced_owner_name,
    disp_req.role as displaced_owner_role,
    disp_req.entity_id as displaced_entity_id,
    disp_ent.name as displaced_entity_name,
    disp.usage as displaced_usage,
    disp_pr.rank as displaced_priority_rank,
    disp.purpose as displaced_purpose,
    disp.headcount as displaced_headcount,
    disp.status as displaced_status,
    disp.start_at as displaced_start_at,
    disp.end_at as displaced_end_at
  from bookings b
  join priority_rules pr on pr.usage = b.usage
  join profiles req on req.id = b.requester_id
  left join entities req_ent on req_ent.id = req.entity_id
  join rooms r on r.id = b.room_id
  join buildings bld on bld.id = r.building_id
  left join entities room_ent on room_ent.id = r.entity_id
  cross join caller c
  left join bookings disp on disp.id = b.displaces_id
  left join profiles disp_req on disp_req.id = disp.requester_id
  left join entities disp_ent on disp_ent.id = disp_req.entity_id
  left join priority_rules disp_pr on disp_pr.usage = disp.usage
  where b.status = 'arbitrage'
    and (
      c.role = 'rectorat'
      or (
        room_ent.kind in ('faculte', 'administration')
        and (
          c.role = 'ats'
          or (c.role = 'faculte' and bld.faculty_id = c.entity_id)
        )
      )
      or (
        coalesce(room_ent.kind, 'departement') = 'departement'
        and disp.id is not null
        and req.entity_id is distinct from disp_req.entity_id
        and c.role = 'faculte'
        and bld.faculty_id = c.entity_id
      )
      or (
        coalesce(room_ent.kind, 'departement') = 'departement'
        and (disp.id is null or req.entity_id is not distinct from disp_req.entity_id)
        and c.role = 'chef_departement'
        and r.entity_id = c.entity_id
      )
    )
  order by pr.rank asc, b.created_at asc;
end $$;

grant execute on function public.list_arbitrages() to authenticated;
