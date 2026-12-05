-- Department heads can validate a pending request when its teacher requester
-- belongs to their department or its room is currently owned by their department.
-- ATS and faculty retain access to shared faculty/administration rooms only.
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

  if my_role() not in ('chef_departement', 'ats', 'faculte', 'rectorat') then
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
      or (
        c.role = 'chef_departement'
        and (
          r.entity_id = c.entity_id
          or (req.role = 'enseignant' and req.entity_id = c.entity_id)
        )
      )
      or (c.role = 'ats' and room_ent.kind in ('faculte', 'administration'))
      or (
        c.role = 'faculte'
        and bld.faculty_id = c.entity_id
        and room_ent.kind in ('faculte', 'administration')
      )
    )
  order by pr.rank asc, b.created_at asc;
end $$;

grant execute on function public.list_pending_requests() to authenticated;

create or replace function public.validate_booking(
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
  v_requester_role app_role;
  v_requester_entity_id int;
  v_room_entity_id int;
  v_room_entity_kind text;
  v_building_faculty_id int;
begin
  if not is_manager() then
    raise exception 'Droits insuffisants';
  end if;

  if not p_approve and coalesce(trim(p_reason), '') = '' then
    raise exception 'Un motif de refus est obligatoire';
  end if;

  select role, entity_id into v_role, v_entity_id
    from profiles
   where id = auth.uid();

  select *
    into b
    from bookings
   where id = p_id
     and status = 'en_attente'
   for update;

  if not found then
    raise exception 'Demande introuvable ou déjà traitée';
  end if;

  select role, entity_id
    into v_requester_role, v_requester_entity_id
    from profiles
   where id = b.requester_id;

  select r.entity_id, e.kind, bld.faculty_id
    into v_room_entity_id, v_room_entity_kind, v_building_faculty_id
    from rooms r
    join buildings bld on bld.id = r.building_id
    left join entities e on e.id = r.entity_id
   where r.id = b.room_id;

  if v_role = 'chef_departement'
     and not (
       coalesce(
         v_requester_role = 'enseignant'
         and v_requester_entity_id = v_entity_id,
         false
       )
       or coalesce(v_room_entity_id = v_entity_id, false)
     ) then
    raise exception 'Accès refusé : demande hors du périmètre de votre département';
  elsif v_role = 'ats' and coalesce(v_room_entity_kind, '') not in ('faculte', 'administration') then
    raise exception 'Accès refusé : cette salle est gérée par son département';
  elsif v_role = 'faculte' then
    if v_building_faculty_id is distinct from v_entity_id then
      raise exception 'Accès refusé : salle hors de votre faculté';
    end if;
    if coalesce(v_room_entity_kind, '') not in ('faculte', 'administration') then
      raise exception 'Accès refusé : cette salle est gérée par son département';
    end if;
  end if;

  update bookings
     set status = case when p_approve then 'confirmee' else 'refusee' end,
         decision_reason = nullif(trim(coalesce(p_reason, '')), '')
   where id = p_id;

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    case when p_approve then 'validation_acceptee' else 'validation_refusee' end,
    'booking',
    p_id,
    nullif(trim(coalesce(p_reason, '')), '')
  );
end $$;

grant execute on function public.validate_booking(bigint, boolean, text) to authenticated;
