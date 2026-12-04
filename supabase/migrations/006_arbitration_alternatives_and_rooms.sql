-- =====================================================================
-- Migration 006 : Alternatives enrichies, arbitrage avec statut 'deplacee',
-- vérification contrainte no_overlap, et droits RLS salles pour rectorat.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Vérification idempotente de la contrainte no_overlap (inclut en_attente)
-- ---------------------------------------------------------------------
do $$
declare
  v_def text;
begin
  select pg_get_constraintdef(c.oid) into v_def
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
   where n.nspname = 'public'
     and t.relname = 'bookings'
     and c.conname = 'no_overlap';

  if v_def is null then
    alter table public.bookings
      add constraint no_overlap exclude using gist
      (room_id with =, tstzrange(start_at, end_at, '[)') with &&)
      where (status in ('en_attente', 'confirmee'));
  elsif position('en_attente' in v_def) = 0 then
    alter table public.bookings drop constraint no_overlap;
    alter table public.bookings
      add constraint no_overlap exclude using gist
      (room_id with =, tstzrange(start_at, end_at, '[)') with &&)
      where (status in ('en_attente', 'confirmee'));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. Trigger de notification : prise en charge du statut 'deplacee'
-- ---------------------------------------------------------------------
create or replace function public.trg_booking_notify_after()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  msg text;
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    msg := case new.status
      when 'confirmee'  then 'Réservation confirmée'
      when 'en_attente' then 'Réservation en attente de validation'
      when 'refusee'    then 'Réservation refusée'
      when 'annulee'    then 'Réservation annulée'
      when 'arbitrage'  then 'Demande en cours d''arbitrage'
      when 'deplacee'   then 'Réservation déplacée par arbitrage'
      else 'Mise à jour de votre réservation'
    end;
    insert into notifications(user_id, title, body, booking_id)
    values (new.requester_id, msg, coalesce(new.decision_reason, ''), new.id);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- 3. find_alternatives : inclut building, floor et vérifie les équipements
-- ---------------------------------------------------------------------
create or replace function public.find_alternatives(
  p_room int,
  p_start timestamptz,
  p_end timestamptz,
  p_headcount int,
  p_equipment text[] default '{}'
) returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'room_id', room_id,
        'code', code,
        'building', building,
        'floor', floor,
        'start', s,
        'end', e,
        'kind', case when kind = 1 then 'autre_salle' else 'autre_creneau' end
      )
      order by kind, score
    ),
    '[]'::jsonb
  )
  from (
    select * from (
      -- 1) Autres salles libres au même créneau
      select
        r.id as room_id,
        r.code,
        b.name as building,
        case when r.level = 0 then 'RDC' else 'Niveau ' || r.level end as floor,
        p_start as s,
        p_end as e,
        1 as kind,
        abs(r.capacity_max - p_headcount)::numeric as score
      from rooms r
      join buildings b on b.id = r.building_id
      where r.id <> p_room
        and r.status = 'disponible'
        and r.capacity_max >= p_headcount
        and r.equipment @> coalesce(p_equipment, '{}')
        and not exists (
          select 1 from bookings k
          where k.room_id = r.id
            and k.status in ('en_attente', 'confirmee')
            and k.start_at < p_end
            and k.end_at > p_start
        )
      union all
      -- 2) Même salle, créneau décalé
      select
        r.id as room_id,
        r.code,
        b.name as building,
        case when r.level = 0 then 'RDC' else 'Niveau ' || r.level end as floor,
        p_start + o as s,
        p_end + o as e,
        2 as kind,
        abs(extract(epoch from o))::numeric as score
      from rooms r
      join buildings b on b.id = r.building_id
      cross join unnest(array['1 hour', '-1 hour', '2 hours', '-2 hours', '3 hours', '-3 hours', '1 day', '2 days']::interval[]) o
      where r.id = p_room
        and r.status = 'disponible'
        and r.capacity_max >= p_headcount
        and r.equipment @> coalesce(p_equipment, '{}')
        and not exists (
          select 1 from bookings k
          where k.room_id = r.id
            and k.status in ('en_attente', 'confirmee')
            and k.start_at < p_end + o
            and k.end_at > p_start + o
        )
    ) u
    order by kind, score
    limit 3
  ) t
$$;

grant execute on function public.find_alternatives(int, timestamptz, timestamptz, int, text[]) to authenticated;

-- ---------------------------------------------------------------------
-- 4. resolve_arbitration : passe la réservation déplacée à 'deplacee'
--    (le trigger trg_booking_notify_after notifie le demandeur déplacé)
-- ---------------------------------------------------------------------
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

  select b1.*
    into b
    from bookings b1
   where b1.id = p_id
     and b1.status = 'arbitrage'
   for update;

  if not found then
    raise exception 'Pas d''arbitrage en cours';
  end if;

  select entity_id into v_room_entity_id
    from rooms
   where id = b.room_id;

  if v_role = 'chef_departement' and v_room_entity_id is distinct from v_entity_id then
    raise exception 'Accès refusé : salle hors de votre département';
  end if;

  if p_approve then
    update bookings k
       set status = 'deplacee',
           decision_reason = coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Déplacée : réservation prioritaire')
     where k.room_id = b.room_id
       and k.id <> b.id
       and k.status in ('en_attente', 'confirmee')
       and k.start_at < b.end_at
       and k.end_at > b.start_at;

    update bookings
       set status = 'confirmee',
           decision_reason = nullif(trim(coalesce(p_reason, '')), '')
     where id = p_id;
  else
    update bookings
       set status = 'refusee',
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

-- ---------------------------------------------------------------------
-- 5. list_arbitrages : retourne la demande prioritaire et la réservation
--    déplacée côte à côte pour ats, chef_departement et rectorat
-- ---------------------------------------------------------------------
create or replace function public.list_arbitrages()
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
  displaced_owner_role app_role,
  displaced_usage usage_type,
  displaced_priority_rank int,
  displaced_purpose text,
  displaced_headcount int,
  displaced_status booking_status,
  displaced_start_at timestamptz,
  displaced_end_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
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
    disp_req.role as displaced_owner_role,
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
  join rooms r on r.id = b.room_id
  join buildings bld on bld.id = r.building_id
  cross join caller c
  left join bookings disp on disp.id = b.displaces_id
  left join profiles disp_req on disp_req.id = disp.requester_id
  left join priority_rules disp_pr on disp_pr.usage = disp.usage
  where b.status = 'arbitrage'
    and (
      c.role in ('ats', 'rectorat')
      or (c.role = 'chef_departement' and r.entity_id = c.entity_id)
    )
  order by pr.rank asc, b.created_at asc;
$$;

grant execute on function public.list_arbitrages() to authenticated;

-- ---------------------------------------------------------------------
-- 6. RLS rooms : autoriser aussi le rectorat à créer/modifier des salles
-- ---------------------------------------------------------------------
do $$ begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'rooms' and policyname = 'rectorat_insert_rooms'
  ) then
    create policy rectorat_insert_rooms on public.rooms for insert to authenticated with check (my_role() = 'rectorat');
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'rooms' and policyname = 'rectorat_update_rooms'
  ) then
    create policy rectorat_update_rooms on public.rooms for update to authenticated using (my_role() = 'rectorat');
  end if;
end $$;
