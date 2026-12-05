-- Align arbitration visibility and resolution with the teacher/room scope
-- used by validation, while keeping faculty, ATS, and rectorate access.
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

  if my_role() not in ('ats', 'chef_departement', 'faculte', 'rectorat') then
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
    (
      disp.id is not null
      and req.entity_id is not null
      and disp_req.entity_id is not null
      and req.entity_id <> disp_req.entity_id
    ) as is_inter_department,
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
  where b.status = 'arbitrage'::booking_status
    and (
      c.role = 'rectorat'
      or (
        c.role = 'chef_departement'
        and (
          (req.role = 'enseignant' and req.entity_id = c.entity_id)
          or (
            disp_req.role = 'enseignant'
            and disp_req.entity_id = c.entity_id
          )
          or r.entity_id = c.entity_id
        )
      )
      or (
        c.role = 'faculte'
        and bld.faculty_id = c.entity_id
        and (
          (
            disp.id is not null
            and req.entity_id is not null
            and disp_req.entity_id is not null
            and req.entity_id <> disp_req.entity_id
          )
          or room_ent.kind in ('faculte', 'administration')
        )
      )
      or (
        c.role = 'ats'
        and room_ent.kind in ('faculte', 'administration')
      )
    )
  order by pr.rank asc, b.created_at asc;
end $$;

grant execute on function public.list_arbitrages() to authenticated;

create or replace function public.resolve_arbitration(
  p_id bigint,
  p_approve boolean,
  p_reason text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b bookings;
  v_role app_role;
  v_entity_id int;
  v_room_entity_id int;
  v_room_entity_kind text;
  v_building_faculty_id int;
  v_req_role app_role;
  v_req_entity_id int;
  v_disp_role app_role;
  v_disp_entity_id int;
  v_is_inter_department boolean;
begin
  if not is_manager() then
    raise exception 'Droits insuffisants';
  end if;

  if not p_approve and coalesce(trim(p_reason), '') = '' then
    raise exception 'Un motif de refus est obligatoire';
  end if;

  select role, entity_id
    into v_role, v_entity_id
    from profiles
   where id = auth.uid();

  select b1.*
    into b
    from bookings b1
   where b1.id = p_id
     and b1.status = 'arbitrage'::booking_status
   for update;

  if not found then
    raise exception 'Pas d''arbitrage en cours';
  end if;

  select
    r.entity_id,
    room_ent.kind,
    bld.faculty_id,
    req.role,
    req.entity_id,
    disp_req.role,
    disp_req.entity_id
    into
      v_room_entity_id,
      v_room_entity_kind,
      v_building_faculty_id,
      v_req_role,
      v_req_entity_id,
      v_disp_role,
      v_disp_entity_id
    from rooms r
    join buildings bld on bld.id = r.building_id
    left join entities room_ent on room_ent.id = r.entity_id
    join profiles req on req.id = b.requester_id
    left join bookings disp on disp.id = b.displaces_id
    left join profiles disp_req on disp_req.id = disp.requester_id
   where r.id = b.room_id;

  v_is_inter_department :=
    v_disp_entity_id is not null
    and v_req_entity_id is not null
    and v_req_entity_id <> v_disp_entity_id;

  if not (
    v_role = 'rectorat'
    or (
      v_role = 'chef_departement'
      and (
        (v_req_role = 'enseignant' and v_req_entity_id = v_entity_id)
        or (
          v_disp_role = 'enseignant'
          and v_disp_entity_id = v_entity_id
        )
        or v_room_entity_id = v_entity_id
      )
    )
    or (
      v_role = 'faculte'
      and v_building_faculty_id = v_entity_id
      and (
        v_is_inter_department
        or v_room_entity_kind in ('faculte', 'administration')
      )
    )
    or (
      v_role = 'ats'
      and v_room_entity_kind in ('faculte', 'administration')
    )
  ) then
    raise exception 'Accès refusé : arbitrage hors de votre périmètre';
  end if;

  if p_approve then
    update bookings k
       set status = 'deplacee'::booking_status,
           decision_reason = coalesce(
             nullif(trim(coalesce(p_reason, '')), ''),
             'Déplacée : réservation prioritaire'
           )
     where k.room_id = b.room_id
       and k.id <> b.id
       and k.status in (
         'en_attente'::booking_status,
         'confirmee'::booking_status
       )
       and k.start_at < b.end_at
       and k.end_at > b.start_at;

    update bookings
       set status = 'confirmee'::booking_status,
           decision_reason = nullif(trim(coalesce(p_reason, '')), '')
     where id = p_id;
  else
    update bookings
       set status = 'refusee'::booking_status,
           decision_reason = nullif(trim(coalesce(p_reason, '')), '')
     where id = p_id;
  end if;

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    case when p_approve then 'arbitrage_accepte' else 'arbitrage_refuse' end,
    'booking',
    p_id,
    nullif(trim(coalesce(p_reason, '')), '')
  );
end $$;

grant execute on function public.resolve_arbitration(bigint, boolean, text) to authenticated;
