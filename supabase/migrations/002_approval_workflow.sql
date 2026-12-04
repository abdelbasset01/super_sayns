-- =====================================================================
-- 002_approval_workflow.sql
-- Additive migration for R13 approval, priority, arbitration, scoping,
-- notifications, audit logging, and pending request listing.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Scoped notification helper:
--    Notifies ATS + chef_departement(s) belonging to the room's entity
--    (never broadcasts to chefs of other entities).
-- ---------------------------------------------------------------------
create or replace function notify_room_managers(
  p_room_id int,
  p_title text,
  p_body text,
  p_booking bigint default null,
  p_ticket bigint default null
) returns void
language sql security definer set search_path = public as $$
  insert into notifications(user_id, title, body, booking_id, ticket_id)
  select p.id, p_title, p_body, p_booking, p_ticket
  from profiles p
  join rooms r on r.id = p_room_id
  where p.role = 'ats'
     or (
       p.role = 'chef_departement'
       and r.entity_id is not null
       and p.entity_id = r.entity_id
     )
$$;

revoke execute on function notify_room_managers(int, text, text, bigint, bigint)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Scoped decision authorization helper:
--    - ats / rectorat: all rooms
--    - chef_departement: only rooms whose entity_id = profiles.entity_id
-- ---------------------------------------------------------------------
create or replace function can_decide_room(p_room_id int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from profiles p
    join rooms r on r.id = p_room_id
    where p.id = auth.uid()
      and (
        p.role in ('ats', 'rectorat')
        or (
          p.role = 'chef_departement'
          and p.entity_id is not null
          and r.entity_id = p.entity_id
        )
      )
  )
$$;

grant execute on function can_decide_room(int) to authenticated;

-- ---------------------------------------------------------------------
-- 3. request_booking:
--    - etudiant: only usage = 'libre' allowed; always starts 'en_attente'
--    - enseignant: always starts 'en_attente'
--    - ats, chef_departement, rectorat: starts 'confirmee' directly
--    - Strictly higher priority (lower rank) than all overlapping active
--      bookings -> 'arbitrage' + displaces_id + notify displaced owner
--      and room's managers
--    - Equal or lower priority -> 'conflit' with 3 alternatives
-- ---------------------------------------------------------------------
create or replace function request_booking(
  p_room int,
  p_start timestamptz,
  p_end timestamptz,
  p_purpose text,
  p_usage usage_type,
  p_headcount int,
  p_equipment text[] default '{}',
  p_idem text default null,
  p_source text default 'ui',
  p_requester uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := coalesce(case when auth.role() = 'service_role' then p_requester end, auth.uid());
  r rooms;
  v_rank int;
  n_conf int;
  n_block int;
  v_id bigint;
  v_status booking_status;
  v_existing bookings;
  v_first bigint;
  v_role app_role;
  v_eq text[] := coalesce(p_equipment, '{}');
begin
  if me is null then
    raise exception 'Authentification requise';
  end if;
  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'Créneau invalide';
  end if;

  if p_idem is not null then
    select * into v_existing from bookings where idempotency_key = p_idem;
    if found then
      return jsonb_build_object(
        'status', v_existing.status,
        'booking_id', v_existing.id,
        'idempotent_replay', true
      );
    end if;
  end if;

  select * into r from rooms where id = p_room;
  if not found then
    raise exception 'Salle introuvable';
  end if;

  select role into v_role from profiles where id = me;
  if not found then
    raise exception 'Profil utilisateur introuvable';
  end if;

  if v_role = 'etudiant' and p_usage <> 'libre' then
    return jsonb_build_object(
      'status', 'refuse',
      'code', 'usage_non_autorise',
      'message', 'Les étudiants ne peuvent réserver qu''avec le type d''usage « libre ».'
    );
  end if;

  select rank into v_rank from priority_rules where usage = p_usage;

  perform pg_advisory_xact_lock(p_room);

  if p_headcount > r.capacity_max then
    return jsonb_build_object(
      'status', 'refuse',
      'code', 'capacite',
      'message', 'Effectif (' || p_headcount || ') supérieur à la capacité maximale (' || r.capacity_max || ')',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  if not (r.equipment @> v_eq) then
    return jsonb_build_object(
      'status', 'refuse',
      'code', 'equipement',
      'message', 'Équipement requis manquant dans cette salle',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  if r.status = 'maintenance' then
    return jsonb_build_object(
      'status', 'conflit',
      'code', 'maintenance',
      'message', 'Salle en maintenance',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  select count(*), count(*) filter (where pr.rank <= v_rank), min(b.id)
    into n_conf, n_block, v_first
  from bookings b
  join priority_rules pr on pr.usage = b.usage
  where b.room_id = p_room
    and b.status in ('en_attente', 'confirmee')
    and b.start_at < p_end and b.end_at > p_start;

  if n_conf > 0 and n_block = 0 then
    insert into bookings(
      room_id, requester_id, start_at, end_at, purpose, usage,
      headcount, equipment, status, displaces_id, source, idempotency_key
    )
    values (
      p_room, me, p_start, p_end, p_purpose, p_usage,
      p_headcount, v_eq, 'arbitrage', v_first, p_source, p_idem
    )
    returning id into v_id;

    -- Notify displaced booking owner(s)
    insert into notifications(user_id, title, body, booking_id)
      select distinct b.requester_id,
             'Votre créneau est demandé par une réservation prioritaire',
             'Arbitrage en cours pour ' || r.code,
             v_id
      from bookings b
      where b.room_id = p_room
        and b.status in ('en_attente', 'confirmee')
        and b.start_at < p_end and b.end_at > p_start;

    -- Notify chef_departement(s) of room entity + ats
    perform notify_room_managers(p_room, 'Arbitrage requis', 'Salle ' || r.code, v_id);

    insert into audit_log(actor, action, entity, entity_id)
      values (me, 'arbitrage_demande', 'booking', v_id);

    return jsonb_build_object(
      'status', 'arbitrage',
      'booking_id', v_id,
      'displaces_id', v_first,
      'message', 'Créneau occupé par une réservation moins prioritaire : arbitrage demandé'
    );
  elsif n_conf > 0 then
    return jsonb_build_object(
      'status', 'conflit',
      'code', 'occupe',
      'message', 'Salle déjà réservée sur ce créneau',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  v_status := case
    when v_role in ('etudiant', 'enseignant') then 'en_attente'::booking_status
    else 'confirmee'::booking_status
  end;

  begin
    insert into bookings(
      room_id, requester_id, start_at, end_at, purpose, usage,
      headcount, equipment, status, source, idempotency_key
    )
    values (
      p_room, me, p_start, p_end, p_purpose, p_usage,
      p_headcount, v_eq, v_status, p_source, p_idem
    )
    returning id into v_id;
  exception when exclusion_violation then
    return jsonb_build_object(
      'status', 'conflit',
      'code', 'occupe',
      'message', 'Salle déjà réservée sur ce créneau',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end;

  if v_status = 'en_attente' then
    perform notify_room_managers(p_room, 'Réservation à valider', 'Salle ' || r.code, v_id);
  end if;

  return jsonb_build_object(
    'status', v_status,
    'booking_id', v_id,
    'message', case v_status
      when 'confirmee' then 'Réservation confirmée'
      else 'Demande envoyée, en attente de validation'
    end
  );
end $$;

-- ---------------------------------------------------------------------
-- 4. validate_booking:
--    - Enforces manager role + entity scope (can_decide_room)
--    - Refusal requires a non-empty reason
--    - Re-checks room status and overlap at decision time
--    - Writes audit_log with actor, action, reason, created_at
--    - trg_booking_notify_after notifies the requester with decision_reason
-- ---------------------------------------------------------------------
create or replace function validate_booking(
  p_id bigint,
  p_approve boolean,
  p_reason text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  b bookings;
  r rooms;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not is_manager() then
    raise exception 'Droits insuffisants';
  end if;

  select * into b from bookings where id = p_id for update;
  if not found then
    raise exception 'Réservation introuvable';
  end if;
  if b.status <> 'en_attente' then
    raise exception 'Réservation non en attente';
  end if;

  if not can_decide_room(b.room_id) then
    raise exception 'Droits insuffisants pour décider sur une salle d''une autre entité';
  end if;

  if not p_approve and v_reason is null then
    raise exception 'Un motif de refus est obligatoire';
  end if;

  if p_approve then
    perform pg_advisory_xact_lock(b.room_id);

    select * into r from rooms where id = b.room_id;
    if r.status = 'maintenance' then
      raise exception 'Impossible de valider : la salle est actuellement en maintenance';
    end if;

    if exists (
      select 1 from bookings k
      where k.room_id = b.room_id
        and k.id <> b.id
        and k.status in ('en_attente', 'confirmee')
        and k.start_at < b.end_at
        and k.end_at > b.start_at
    ) then
      raise exception 'Créneau déjà pris entre-temps par une autre réservation';
    end if;

    begin
      update bookings
         set status = 'confirmee',
             decision_reason = v_reason
       where id = p_id;
    exception when exclusion_violation then
      raise exception 'Créneau déjà pris entre-temps par une autre réservation';
    end;
  else
    update bookings
       set status = 'refusee',
           decision_reason = v_reason
     where id = p_id;
  end if;

  insert into audit_log(actor, action, entity, entity_id, reason, created_at)
    values (
      auth.uid(),
      case when p_approve then 'validation' else 'refus' end,
      'booking',
      p_id,
      v_reason,
      now()
    );
end $$;

-- ---------------------------------------------------------------------
-- 5. resolve_arbitration:
--    - Enforces manager role + entity scope (can_decide_room)
--    - Refusal requires a non-empty reason
--    - Re-checks room maintenance / equal-or-higher overlap before approval
--    - Cancels displaced lower-priority bookings (notifying owners via trigger)
--    - Writes audit_log with actor, action, reason, created_at
-- ---------------------------------------------------------------------
create or replace function resolve_arbitration(
  p_id bigint,
  p_approve boolean,
  p_reason text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  b bookings;
  r rooms;
  v_rank int;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not is_manager() then
    raise exception 'Droits insuffisants';
  end if;

  select * into b from bookings where id = p_id and status = 'arbitrage' for update;
  if not found then
    raise exception 'Pas d''arbitrage en cours';
  end if;

  if not can_decide_room(b.room_id) then
    raise exception 'Droits insuffisants pour arbitrer une salle d''une autre entité';
  end if;

  if not p_approve and v_reason is null then
    raise exception 'Un motif de refus est obligatoire';
  end if;

  if p_approve then
    perform pg_advisory_xact_lock(b.room_id);

    select * into r from rooms where id = b.room_id;
    if r.status = 'maintenance' then
      raise exception 'Impossible de valider : la salle est actuellement en maintenance';
    end if;

    select rank into v_rank from priority_rules where usage = b.usage;
    if exists (
      select 1
      from bookings k
      join priority_rules pr on pr.usage = k.usage
      where k.room_id = b.room_id
        and k.id <> b.id
        and k.status in ('en_attente', 'confirmee')
        and k.start_at < b.end_at
        and k.end_at > b.start_at
        and pr.rank <= v_rank
    ) then
      raise exception 'Un créneau de priorité égale ou supérieure occupe désormais cette salle';
    end if;

    update bookings k
       set status = 'annulee',
           decision_reason = coalesce(v_reason, 'Déplacé : réservation prioritaire')
     where k.room_id = b.room_id
       and k.id <> b.id
       and k.status in ('en_attente', 'confirmee')
       and k.start_at < b.end_at
       and k.end_at > b.start_at;

    update bookings
       set status = 'confirmee',
           decision_reason = v_reason
     where id = p_id;
  else
    update bookings
       set status = 'refusee',
           decision_reason = v_reason
     where id = p_id;
  end if;

  insert into audit_log(actor, action, entity, entity_id, reason, created_at)
    values (
      auth.uid(),
      case when p_approve then 'arbitrage_accepte' else 'arbitrage_refuse' end,
      'booking',
      p_id,
      v_reason,
      now()
    );
end $$;

-- ---------------------------------------------------------------------
-- 6. list_pending_requests():
--    Returns pending ('en_attente' / 'arbitrage') bookings within the
--    caller's scope (ats/rectorat = all; chef_departement = own entity;
--    others = empty), ordered by priority rank ASC then created_at ASC.
-- ---------------------------------------------------------------------
create or replace function list_pending_requests()
returns table (
  booking_id bigint,
  status booking_status,
  priority_rank int,
  usage usage_type,
  usage_label text,
  requester_id uuid,
  requester_name text,
  requester_role app_role,
  room_id int,
  room_code text,
  building text,
  start_at timestamptz,
  end_at timestamptz,
  slot text,
  purpose text,
  headcount int,
  equipment text[],
  created_at timestamptz,
  displaced_booking jsonb
)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  return query
  select
    b.id as booking_id,
    b.status,
    pr.rank as priority_rank,
    b.usage,
    case b.usage
      when 'cours'     then 'Cours'
      when 'examen'    then 'Examen'
      when 'evenement' then 'Événement'
      when 'reunion'   then 'Réunion'
      when 'libre'     then 'Travail libre'
    end as usage_label,
    b.requester_id,
    req.full_name as requester_name,
    req.role as requester_role,
    b.room_id,
    r.code as room_code,
    bld.name as building,
    b.start_at,
    b.end_at,
    to_char(b.start_at at time zone 'Africa/Algiers', 'DD/MM/YYYY HH24:MI')
      || ' – ' ||
      to_char(b.end_at at time zone 'Africa/Algiers', 'HH24:MI') as slot,
    b.purpose,
    b.headcount,
    b.equipment,
    b.created_at,
    case
      when b.status = 'arbitrage' and db.id is not null then
        jsonb_build_object(
          'id', db.id,
          'owner', dp.full_name,
          'usage', db.usage,
          'start_at', db.start_at,
          'end_at', db.end_at,
          'slot',
            to_char(db.start_at at time zone 'Africa/Algiers', 'DD/MM/YYYY HH24:MI')
            || ' – ' ||
            to_char(db.end_at at time zone 'Africa/Algiers', 'HH24:MI')
        )
      else null
    end as displaced_booking
  from bookings b
  join priority_rules pr on pr.usage = b.usage
  join profiles req on req.id = b.requester_id
  join rooms r on r.id = b.room_id
  join buildings bld on bld.id = r.building_id
  left join bookings db on db.id = b.displaces_id
  left join profiles dp on dp.id = db.requester_id
  where b.status in ('en_attente', 'arbitrage')
    and can_decide_room(b.room_id)
  order by pr.rank asc, b.created_at asc, b.id asc;
end $$;

grant execute on function list_pending_requests() to authenticated;
