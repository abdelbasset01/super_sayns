-- =====================================================================
-- Migration 003 : Correction du flux de demandes (enseignant -> chef)
-- Additive uniquement : aucune suppression de table, colonne ou fonction.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Diagnostic & réparation des entity_id NULL (rooms & profiles)
-- ---------------------------------------------------------------------
do $$
declare
  v_info_entity_id int;
  v_admin_entity_id int;
begin
  select id into v_info_entity_id
    from public.entities
   where name = 'Département d''Informatique'
   order by id limit 1;

  select id into v_admin_entity_id
    from public.entities
   where name = 'Administration'
   order by id limit 1;

  if v_info_entity_id is not null then
    update public.rooms
       set entity_id = v_info_entity_id
     where entity_id is null;

    update public.profiles
       set entity_id = v_info_entity_id
     where entity_id is null
       and role in ('etudiant', 'enseignant', 'chef_departement');
  end if;

  if v_admin_entity_id is not null then
    update public.profiles
       set entity_id = v_admin_entity_id
     where entity_id is null
       and role in ('ats', 'rectorat');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. Correction de request_booking (statut en_attente pour enseignant,
--    règles d'usage par rôle, arbitrage et notifications ciblées)
-- ---------------------------------------------------------------------
create or replace function public.request_booking(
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
language plpgsql
security definer
set search_path = public
as $$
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
  v_requester_name text;
  v_eq text[] := coalesce(p_equipment, '{}');
  v_usage_label text;
  v_slot_label text;
  v_notif_title text;
  v_notif_body text;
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

  select role, full_name into v_role, v_requester_name
    from profiles
   where id = me;

  if v_role is null then
    raise exception 'Profil utilisateur introuvable';
  end if;

  -- Contrôle des types d'usage autorisés par rôle
  if v_role = 'etudiant' and p_usage <> 'libre' then
    raise exception 'Les étudiants peuvent réserver uniquement en usage libre';
  end if;

  if v_role = 'enseignant' and p_usage not in ('cours', 'examen', 'evenement', 'reunion') then
    raise exception 'Usage non autorisé pour un enseignant';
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

  v_usage_label := case p_usage
    when 'cours' then 'Cours'
    when 'examen' then 'Examen'
    when 'evenement' then 'Événement'
    when 'reunion' then 'Réunion'
    else 'Usage libre'
  end;

  v_slot_label := to_char(p_start at time zone 'Africa/Algiers', 'DD/MM/YYYY HH24:MI')
    || '–' || to_char(p_end at time zone 'Africa/Algiers', 'HH24:MI');

  select count(*), count(*) filter (where pr.rank <= v_rank), min(b.id)
    into n_conf, n_block, v_first
    from bookings b
    join priority_rules pr on pr.usage = b.usage
   where b.room_id = p_room
     and b.status in ('en_attente', 'confirmee')
     and b.start_at < p_end
     and b.end_at > p_start;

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

    -- Notification aux occupants déplacés
    insert into notifications(user_id, title, body, booking_id)
    select b.requester_id,
           'Votre créneau est demandé par une réservation prioritaire',
           'Arbitrage en cours pour ' || r.code || ' (' || v_slot_label || ')',
           v_id
      from bookings b
     where b.room_id = p_room
       and b.status in ('en_attente', 'confirmee')
       and b.start_at < p_end
       and b.end_at > p_start;

    -- Notification au(x) chef(s) de l'entité de la salle + ATS
    v_notif_title := 'Nouvel arbitrage de salle';
    v_notif_body := coalesce(v_requester_name, 'Demandeur')
      || ' • ' || r.code || ' • ' || v_slot_label || ' • Priorité : ' || v_usage_label;

    insert into notifications(user_id, title, body, booking_id)
    select p.id, v_notif_title, v_notif_body, v_id
      from profiles p
     where (p.role = 'chef_departement' and p.entity_id = r.entity_id)
        or p.role = 'ats';

    insert into audit_log(actor, action, entity, entity_id)
    values (me, 'arbitrage_demande', 'booking', v_id);

    return jsonb_build_object(
      'status', 'arbitrage',
      'booking_id', v_id,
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

  -- Étudiants et enseignants passent par la validation ('en_attente')
  v_status := case
    when v_role in ('etudiant', 'enseignant') then 'en_attente'
    else 'confirmee'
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
    v_notif_title := 'Nouvelle demande de salle';
    v_notif_body := coalesce(v_requester_name, 'Demandeur')
      || ' • ' || r.code || ' • ' || v_slot_label || ' • Priorité : ' || v_usage_label;

    insert into notifications(user_id, title, body, booking_id)
    select p.id, v_notif_title, v_notif_body, v_id
      from profiles p
     where (p.role = 'chef_departement' and p.entity_id = r.entity_id)
        or p.role = 'ats';
  end if;

  return jsonb_build_object(
    'status', v_status,
    'booking_id', v_id,
    'message', case v_status
      when 'confirmee' then 'Réservation confirmée'
      else 'Demande envoyée au chef de département, en attente de validation'
    end
  );
end $$;

-- ---------------------------------------------------------------------
-- 3. RPC list_pending_requests() scopée et triée par priorité + date
-- ---------------------------------------------------------------------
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
    disp.usage as displaced_usage,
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
  where b.status in ('en_attente', 'arbitrage')
    and (
      c.role in ('ats', 'rectorat')
      or (c.role = 'chef_departement' and r.entity_id = c.entity_id)
    )
  order by pr.rank asc, b.created_at asc;
$$;

grant execute on function public.list_pending_requests() to authenticated;

-- ---------------------------------------------------------------------
-- 4. Validation & Arbitrage : contrôle d'entité chef + motif sur refus
-- ---------------------------------------------------------------------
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

  select r.entity_id into v_room_entity_id
    from bookings b
    join rooms r on r.id = b.room_id
   where b.id = p_id
     and b.status = 'en_attente'
   for update of b;

  if not found then
    raise exception 'Réservation non en attente';
  end if;

  if v_role = 'chef_departement' and v_room_entity_id is distinct from v_entity_id then
    raise exception 'Accès refusé : salle hors de votre département';
  end if;

  update bookings
     set status = case when p_approve then 'confirmee' else 'refusee' end::booking_status,
         decision_reason = nullif(trim(coalesce(p_reason, '')), '')
   where id = p_id
     and status = 'en_attente';

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    case when p_approve then 'validation' else 'refus' end,
    'booking',
    p_id,
    p_reason
  );
end $$;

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
       set status = 'annulee',
           decision_reason = coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Déplacé : réservation prioritaire')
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
    p_reason
  );
end $$;

-- ---------------------------------------------------------------------
-- 5. Vérification idempotente des politiques RLS requises
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.bookings enable row level security;
alter table public.notifications enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'read_all'
  ) then
    create policy read_all on public.profiles for select to authenticated using (true);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'rooms' and policyname = 'read_all'
  ) then
    create policy read_all on public.rooms for select to authenticated using (true);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'bookings' and policyname = 'read_all'
  ) then
    create policy read_all on public.bookings for select to authenticated using (true);
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'notifications' and policyname = 'own_notifs'
  ) then
    create policy own_notifs on public.notifications for select to authenticated using (user_id = auth.uid());
  end if;

  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'notifications' and policyname = 'own_notifs_upd'
  ) then
    create policy own_notifs_upd on public.notifications for update to authenticated using (user_id = auth.uid());
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 6. Realtime : publication supabase_realtime + REPLICA IDENTITY FULL
-- ---------------------------------------------------------------------
alter table public.bookings replica identity full;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bookings'
    ) then
      alter publication supabase_realtime add table public.bookings;
    end if;

    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
    ) then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end $$;
