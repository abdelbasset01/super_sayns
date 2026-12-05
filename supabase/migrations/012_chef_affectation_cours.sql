-- =====================================================================
-- 012_chef_affectation_cours.sql
-- Chef de departement: assign a lesson to a teacher in a room.
-- The booking belongs to the teacher. Additive only.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. List teachers of the chef's own department
-- ---------------------------------------------------------------------
create or replace function public.list_dept_teachers_for_chef()
returns table (
  id uuid,
  full_name text,
  email text
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name, u.email::text
  from public.profiles p
  join public.entities e_chef on e_chef.id = (select entity_id from public.profiles where id = auth.uid())
  join public.profiles caller on caller.id = auth.uid()
  left join auth.users u on u.id = p.id
  where caller.role = 'chef_departement'
    and p.role = 'enseignant'
    and p.entity_id = caller.entity_id
  order by p.full_name;
$$;

grant execute on function public.list_dept_teachers_for_chef() to authenticated;

-- ---------------------------------------------------------------------
-- 2. List assignable rooms for a slot (chef's dept + usage commun of faculty)
--    Returns availability status and conflict details.
-- ---------------------------------------------------------------------
create or replace function public.list_rooms_for_assignment(
  p_start timestamptz,
  p_end timestamptz,
  p_headcount int default null,
  p_equipment text[] default '{}'
)
returns table (
  room_id int,
  code text,
  building text,
  level int,
  type room_type,
  capacity_nominal int,
  capacity_max int,
  equipment text[],
  room_status room_status,
  entity_kind text,
  entity_name text,
  availability text,
  conflict_booking_id bigint,
  conflict_usage usage_type,
  conflict_priority_rank int,
  conflict_status booking_status
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_caller profiles;
  v_faculty_id int;
begin
  select * into v_caller from public.profiles where id = auth.uid();
  if v_caller.role <> 'chef_departement' then
    raise exception 'Droits insuffisants';
  end if;

  select parent_id into v_faculty_id
    from public.entities
   where id = v_caller.entity_id;

  return query
  with scoped_rooms as (
    select
      r.id as rid,
      r.code as rcode,
      b.name as bname,
      r.level as rlevel,
      r.type as rtype,
      r.capacity_nominal as rcap_nom,
      r.capacity_max as rcap_max,
      r.equipment as reqp,
      r.status as rstatus,
      e.kind as ekind,
      e.name as ename
    from public.rooms r
    join public.buildings b on b.id = r.building_id
    left join public.entities e on e.id = r.entity_id
    where (
      r.entity_id = v_caller.entity_id
      or (
        v_faculty_id is not null
        and e.kind = 'faculte'
        and e.id = v_faculty_id
      )
    )
  ),
  conflicts as (
    -- pick the most blocking booking for the slot (highest priority = lowest rank)
    select distinct on (bk.room_id)
      bk.room_id,
      bk.id as bid,
      bk.usage as busage,
      pr.rank as brank,
      bk.status as bstatus
    from public.bookings bk
    join public.priority_rules pr on pr.usage = bk.usage
    where bk.status in ('en_attente', 'confirmee')
      and p_start is not null and p_end is not null
      and bk.start_at < p_end and bk.end_at > p_start
    order by bk.room_id, pr.rank asc, bk.created_at asc
  )
  select
    sr.rid,
    sr.rcode,
    sr.bname,
    sr.rlevel,
    sr.rtype,
    sr.rcap_nom,
    sr.rcap_max,
    sr.reqp,
    sr.rstatus,
    sr.ekind,
    sr.ename,
    case
      when sr.rstatus = 'maintenance' then 'maintenance'
      when p_start is not null and p_end is not null and c.bid is not null then 'occupe'
      else 'libre'
    end as availability,
    c.bid as conflict_booking_id,
    c.busage as conflict_usage,
    c.brank as conflict_priority_rank,
    c.bstatus as conflict_status
  from scoped_rooms sr
  left join conflicts c on c.room_id = sr.rid
  order by
    case
      when sr.rstatus <> 'maintenance'
        and (p_start is null or p_end is null or c.bid is null)
        and (p_headcount is null or sr.rcap_max >= p_headcount)
        and sr.reqp @> coalesce(p_equipment, '{}')
      then 0 else 1
    end,
    abs(sr.rcap_max - coalesce(p_headcount, sr.rcap_max)) asc,
    sr.rcode asc;
end;
$$;

grant execute on function public.list_rooms_for_assignment(timestamptz, timestamptz, int, text[]) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Chef assigns a course on behalf of a teacher.
--    - caller must be chef_departement
--    - teacher must be enseignant in same department
--    - room must be in chef's department or usage commun (faculty entity of same faculty)
--    - booking requester = teacher, usage = cours, priority 1
--    - if free: confirmed immediately + notify teacher "Cours affecté ..."
--    - if occupied by lower priority: arbitrage (usual flow)
--    - if occupied by cours (same) or capacity/equipment issue: refuse with alternatives
-- ---------------------------------------------------------------------
create or replace function public.chef_assign_course(
  p_teacher uuid,
  p_room int,
  p_start timestamptz,
  p_end timestamptz,
  p_purpose text,
  p_headcount int,
  p_equipment text[] default '{}'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller profiles;
  v_teacher profiles;
  v_room rooms;
  v_room_entity entities;
  v_faculty_id int;
  v_rank int;
  n_conf int;
  n_block int;
  v_first bigint;
  v_id bigint;
  v_status booking_status;
  v_eq text[] := coalesce(p_equipment, '{}');
  v_usage_label text := 'Cours';
  v_slot_label text;
  v_teacher_name text;
  v_room_code text;
  v_msg text;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  select * into v_caller from public.profiles where id = auth.uid();
  if v_caller.role <> 'chef_departement' then
    raise exception 'Seul un chef de département peut affecter un cours';
  end if;

  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'Créneau invalide';
  end if;

  if p_teacher is null then
    raise exception 'Enseignant requis';
  end if;

  select * into v_teacher from public.profiles where id = p_teacher;
  if not found or v_teacher.role <> 'enseignant' then
    raise exception 'Enseignant introuvable';
  end if;

  if v_teacher.entity_id is distinct from v_caller.entity_id then
    raise exception 'Vous ne pouvez affecter un cours qu''à un enseignant de votre département';
  end if;

  select * into v_room from public.rooms where id = p_room;
  if not found then
    raise exception 'Salle introuvable';
  end if;

  select * into v_room_entity from public.entities where id = v_room.entity_id;
  select parent_id into v_faculty_id from public.entities where id = v_caller.entity_id;

  -- room must belong to chef's department OR be "usage commun" (faculty entity) of same faculty
  if not (
    v_room.entity_id = v_caller.entity_id
    or (
      v_faculty_id is not null
      and v_room_entity.kind = 'faculte'
      and v_room_entity.id = v_faculty_id
    )
  ) then
    raise exception 'Salle hors périmètre : utilisez une salle de votre département ou une salle à usage commun de votre faculté';
  end if;

  select rank into v_rank from public.priority_rules where usage = 'cours';
  if v_rank is null then v_rank := 1; end if;

  perform pg_advisory_xact_lock(p_room);

  v_room_code := v_room.code;
  v_teacher_name := coalesce(v_teacher.full_name, 'Enseignant');
  v_slot_label := to_char(p_start at time zone 'Africa/Algiers', 'DD/MM/YYYY HH24:MI')
    || ' - ' || to_char(p_end at time zone 'Africa/Algiers', 'HH24:MI');

  if p_headcount is null or p_headcount < 1 then
    raise exception 'Effectif invalide';
  end if;

  if p_headcount > v_room.capacity_max then
    return jsonb_build_object(
      'status', 'refuse',
      'code', 'capacite',
      'message', 'Effectif (' || p_headcount || ') supérieur à la capacité maximale (' || v_room.capacity_max || ')',
      'alternatives', public.find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  if not (v_room.equipment @> v_eq) then
    return jsonb_build_object(
      'status', 'refuse',
      'code', 'equipement',
      'message', 'Équipement requis manquant dans cette salle',
      'alternatives', public.find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  if v_room.status = 'maintenance' then
    return jsonb_build_object(
      'status', 'conflit',
      'code', 'maintenance',
      'message', 'Salle en maintenance',
      'alternatives', public.find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  select count(*), count(*) filter (where pr.rank <= v_rank), min(b.id)
    into n_conf, n_block, v_first
  from public.bookings b
  join public.priority_rules pr on pr.usage = b.usage
  where b.room_id = p_room
    and b.status in ('en_attente', 'confirmee')
    and b.start_at < p_end and b.end_at > p_start;

  if n_conf > 0 and n_block = 0 then
    -- lower-priority bookings only => arbitration (usual flow)
    insert into public.bookings(
      room_id, requester_id, start_at, end_at, purpose, usage,
      headcount, equipment, status, displaces_id, source
    )
    values (
      p_room, p_teacher, p_start, p_end, p_purpose, 'cours',
      p_headcount, v_eq, 'arbitrage', v_first, 'chef_affectation'
    )
    returning id into v_id;

    -- Notify displaced booking owner(s)
    insert into public.notifications(user_id, title, body, booking_id)
      select distinct b.requester_id,
             'Votre créneau est demandé par une réservation prioritaire',
             'Arbitrage en cours pour ' || v_room_code || ' (' || v_slot_label || ')',
             v_id
      from public.bookings b
     where b.room_id = p_room
       and b.status in ('en_attente', 'confirmee')
       and b.start_at < p_end and b.end_at > p_start;

    -- Notify managers for arbitration
    perform public.notify_room_managers(p_room, 'Arbitrage requis', 'Salle ' || v_room_code || ' (' || v_slot_label || ')', v_id);

    insert into public.audit_log(actor, action, entity, entity_id, reason)
      values (auth.uid(), 'affectation_cours_arbitrage', 'booking', v_id,
              'Affectation cours par chef pour ' || v_teacher_name || ' : ' || p_purpose);

    return jsonb_build_object(
      'status', 'arbitrage',
      'booking_id', v_id,
      'displaces_id', v_first,
      'message', 'Créneau occupé par une réservation moins prioritaire : arbitrage demandé'
    );

  elsif n_conf > 0 then
    -- occupied by same or higher priority (another cours, etc.) => refuse
    return jsonb_build_object(
      'status', 'refuse',
      'code', 'occupe',
      'message', 'Salle déjà réservée sur ce créneau par une réservation de priorité égale ou supérieure',
      'alternatives', public.find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  -- Free slot => confirmed directly (chef is manager)
  v_status := 'confirmee';
  begin
    insert into public.bookings(
      room_id, requester_id, start_at, end_at, purpose, usage,
      headcount, equipment, status, source
    )
    values (
      p_room, p_teacher, p_start, p_end, p_purpose, 'cours',
      p_headcount, v_eq, v_status, 'chef_affectation'
    )
    returning id into v_id;
  exception when exclusion_violation then
    return jsonb_build_object(
      'status', 'conflit',
      'code', 'occupe',
      'message', 'Salle déjà réservée sur ce créneau',
      'alternatives', public.find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end;

  -- Specific notification as required
  v_msg := 'Cours affecté : ' || coalesce(nullif(trim(p_purpose), ''), 'Cours')
           || ', salle ' || v_room_code || ', ' || v_slot_label;
  insert into public.notifications(user_id, title, body, booking_id)
  values (p_teacher, 'Cours affecté', v_msg, v_id);

  insert into public.audit_log(actor, action, entity, entity_id, reason)
    values (auth.uid(), 'affectation_cours', 'booking', v_id,
            'Affectation cours pour ' || v_teacher_name || ' : ' || p_purpose);

  return jsonb_build_object(
    'status', 'confirmee',
    'booking_id', v_id,
    'message', 'Cours affecté et confirmé'
  );
end;
$$;

grant execute on function public.chef_assign_course(uuid, int, timestamptz, timestamptz, text, int, text[]) to authenticated;
