-- Migration 020: keep the teacher-or-room department scope from migration 016 and explicitly
-- cast the CASE result to booking_status before assigning it to bookings.status.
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
     set status = (case when p_approve then 'confirmee' else 'refusee' end)::booking_status,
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
