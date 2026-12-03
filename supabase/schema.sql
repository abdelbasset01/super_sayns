-- =====================================================================
-- R13 – Gestion des salles : PostgreSQL / Supabase Schema
-- =====================================================================
create extension if not exists btree_gist;

-- -------------------------------------------------------------- enums
create type app_role as enum ('etudiant', 'enseignant', 'ats', 'chef_departement', 'rectorat');
create type room_type as enum ('amphi', 'salle_td_tp', 'labo', 'salle_reunion', 'visio', 'sport');
create type room_status as enum ('disponible', 'maintenance');
-- ordre = priorite (cours > examen > evenement > reunion > libre)
create type usage_type as enum ('cours', 'examen', 'evenement', 'reunion', 'libre');
create type booking_status as enum ('en_attente', 'confirmee', 'refusee', 'annulee', 'arbitrage');
create type ticket_status as enum ('signale', 'planifie', 'en_cours', 'resolu', 'clos');
create type urgency_level as enum ('faible', 'normale', 'haute', 'critique');

-- ------------------------------------------------------------- tables
create table entities (
  id serial primary key,
  name text not null,
  kind text default 'departement'
);

create table buildings (
  id serial primary key,
  name text not null,
  entity_id int references entities
);

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  role app_role not null default 'etudiant',
  entity_id int references entities
);

create table priority_rules (
  usage usage_type primary key,
  rank int not null unique
);

insert into priority_rules values
  ('cours', 1),
  ('examen', 2),
  ('evenement', 3),
  ('reunion', 4),
  ('libre', 5);

create table rooms (
  id serial primary key,
  code text not null unique,
  building_id int not null references buildings,
  level int not null default 0,
  type room_type not null,
  capacity_nominal int not null check (capacity_nominal > 0),
  capacity_max int not null,
  equipment text[] not null default '{}',   -- projecteur, tbi, climatisation, acces_pmr, reseau
  entity_id int references entities,
  status room_status not null default 'disponible',
  check (capacity_max >= capacity_nominal)
);

create index rooms_equipment_gin on rooms using gin (equipment);
create index rooms_search on rooms (building_id, type, capacity_max);

create table bookings (
  id bigserial primary key,
  room_id int not null references rooms,
  requester_id uuid not null references profiles,
  start_at timestamptz not null,
  end_at timestamptz not null,
  purpose text,
  usage usage_type not null,
  headcount int not null check (headcount > 0),
  equipment text[] not null default '{}',
  status booking_status not null default 'en_attente',
  displaces_id bigint references bookings,
  decision_reason text,
  flagged boolean not null default false,
  flag_reason text,
  source text not null default 'ui',
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at > start_at),
  -- ZERO double booking: la base refuse tout chevauchement, meme concurrent
  constraint no_overlap exclude using gist
    (room_id with =, tstzrange(start_at, end_at, '[)') with &&)
    where (status in ('en_attente', 'confirmee'))
);

create index bookings_range on bookings using gist (room_id, tstzrange(start_at, end_at, '[)'));
create index bookings_requester on bookings (requester_id);
create index bookings_status_start on bookings (status, start_at);

create table tickets (
  id bigserial primary key,
  number text generated always as ('T-' || lpad(id::text, 4, '0')) stored,
  room_id int not null references rooms,
  reporter_id uuid not null references profiles,
  description text not null,
  urgency urgency_level not null default 'normale',
  photo_paths text[] not null default '{}',
  status ticket_status not null default 'signale',
  progress int not null default 0 check (progress between 0 and 100),
  provider text,
  quote numeric,
  final_cost numeric,
  planned_start timestamptz,
  planned_end timestamptz,
  created_at timestamptz not null default now()
);

create index tickets_room_status on tickets (room_id, status);
create index tickets_reporter on tickets (reporter_id);

create table ticket_events (
  id bigserial primary key,
  ticket_id bigint not null references tickets on delete cascade,
  status ticket_status not null,
  progress int not null default 0,
  note text,
  actor uuid references profiles,
  created_at timestamptz not null default now()
);

create index ticket_events_ticket on ticket_events (ticket_id, created_at);

create table notifications (
  id bigserial primary key,
  user_id uuid not null references profiles,
  title text not null,
  body text default '',
  booking_id bigint references bookings,
  ticket_id bigint references tickets on delete set null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index notifications_user on notifications (user_id, read);

create table audit_log (
  id bigserial primary key,
  actor uuid,
  action text not null,
  entity text not null,
  entity_id bigint,
  reason text,
  created_at timestamptz not null default now()
);

create index audit_log_entity on audit_log (entity, entity_id);

-- ------------------------------------------------------------ helpers
create or replace function my_role() returns app_role
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() $$;

create or replace function is_manager() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('ats', 'chef_departement', 'rectorat'), false) $$;

create or replace function notify(
  p_user uuid, p_title text, p_body text default '',
  p_booking bigint default null, p_ticket bigint default null
) returns void
language sql security definer set search_path = public as
$$
  insert into notifications(user_id, title, body, booking_id, ticket_id)
  values (p_user, p_title, p_body, p_booking, p_ticket)
$$;

create or replace function notify_managers(
  p_title text, p_body text, p_booking bigint default null, p_ticket bigint default null
) returns void
language sql security definer set search_path = public as
$$
  insert into notifications(user_id, title, body, booking_id, ticket_id)
  select id, p_title, p_body, p_booking, p_ticket
  from profiles
  where role in ('ats', 'chef_departement')
$$;

-- ----------------------------------------------------------- triggers
create or replace function trg_booking_touch() returns trigger language plpgsql as
$$ begin new.updated_at := now(); return new; end $$;

create trigger bookings_touch
  before update on bookings
  for each row execute function trg_booking_touch();

create or replace function trg_booking_notify_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare msg text;
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    msg := case new.status
      when 'confirmee'  then 'Réservation confirmée'
      when 'en_attente' then 'Réservation en attente de validation'
      when 'refusee'    then 'Réservation refusée'
      when 'annulee'    then 'Réservation annulée'
      when 'arbitrage'  then 'Demande en cours d''arbitrage'
    end;
    insert into notifications(user_id, title, body, booking_id)
    values (new.requester_id, msg, coalesce(new.decision_reason, ''), new.id);
  end if;
  return null;
end $$;

create trigger bookings_notify
  after insert or update of status on bookings
  for each row execute function trg_booking_notify_after();

-- ------------------------------------------------- alternatives (RE-03)
create or replace function find_alternatives(
  p_room int, p_start timestamptz, p_end timestamptz,
  p_headcount int, p_equipment text[] default '{}'
) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'room_id', room_id, 'code', code, 'start', s, 'end', e,
      'kind', case when kind = 1 then 'autre_salle' else 'autre_creneau' end)
      order by kind, score), '[]'::jsonb)
  from (
    select * from (
      -- 1) autres salles libres au meme creneau
      select r.id room_id, r.code, p_start s, p_end e, 1 kind,
             abs(r.capacity_max - p_headcount)::numeric score
      from rooms r
      where r.id <> p_room
        and r.status = 'disponible'
        and r.capacity_max >= p_headcount
        and r.equipment @> coalesce(p_equipment, '{}')
        and not exists (
          select 1 from bookings b
          where b.room_id = r.id
            and b.status in ('en_attente', 'confirmee')
            and b.start_at < p_end and b.end_at > p_start
        )
      union all
      -- 2) meme salle, creneau decale
      select r.id, r.code, p_start + o, p_end + o, 2, abs(extract(epoch from o))::numeric
      from rooms r
      cross join unnest(array['-1 hour', '1 hour', '-2 hours', '2 hours']::interval[]) o
      where r.id = p_room
        and r.status = 'disponible'
        and r.capacity_max >= p_headcount
        and not exists (
          select 1 from bookings b
          where b.room_id = r.id
            and b.status in ('en_attente', 'confirmee')
            and b.start_at < p_end + o and b.end_at > p_start + o
        )
    ) u order by kind, score limit 3
  ) t
$$;

-- ------------------------------------- recherche + disponibilite (SA-03)
create or replace function room_availability(
  p_start timestamptz default null, p_end timestamptz default null,
  p_min_capacity int default null, p_equipment text[] default '{}',
  p_building int default null, p_type room_type default null, p_only_free boolean default false
)
returns table (
  room_id int, code text, building text, level int, type room_type,
  capacity_nominal int, capacity_max int, equipment text[], status room_status, availability text
)
language sql stable security definer set search_path = public as $$
  select * from (
    select r.id, r.code, b.name, r.level, r.type, r.capacity_nominal, r.capacity_max, r.equipment, r.status,
      case
        when r.status = 'maintenance' then 'maintenance'
        when p_start is not null and p_end is not null and exists (
          select 1 from bookings k
          where k.room_id = r.id
            and k.status in ('en_attente', 'confirmee')
            and k.start_at < p_end and k.end_at > p_start
        ) then 'occupe'
        else 'libre'
      end as availability
    from rooms r
    join buildings b on b.id = r.building_id
    where (p_min_capacity is null or r.capacity_max >= p_min_capacity)
      and r.equipment @> coalesce(p_equipment, '{}')
      and (p_building is null or r.building_id = p_building)
      and (p_type is null or r.type = p_type)
  ) x
  where (not p_only_free or x.availability = 'libre')
  order by x.code
$$;

-- ---------------------------------------------- reservation (RE-01..05)
create or replace function request_booking(
  p_room int, p_start timestamptz, p_end timestamptz, p_purpose text, p_usage usage_type,
  p_headcount int, p_equipment text[] default '{}', p_idem text default null,
  p_source text default 'ui', p_requester uuid default null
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
  if me is null then raise exception 'Authentification requise'; end if;
  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'Créneau invalide';
  end if;

  if p_idem is not null then
    select * into v_existing from bookings where idempotency_key = p_idem;
    if found then
      return jsonb_build_object('status', v_existing.status, 'booking_id', v_existing.id, 'idempotent_replay', true);
    end if;
  end if;

  select * into r from rooms where id = p_room;
  if not found then raise exception 'Salle introuvable'; end if;
  select role into v_role from profiles where id = me;
  select rank into v_rank from priority_rules where usage = p_usage;

  perform pg_advisory_xact_lock(p_room);

  if p_headcount > r.capacity_max then
    return jsonb_build_object(
      'status', 'refuse', 'code', 'capacite',
      'message', 'Effectif (' || p_headcount || ') supérieur à la capacité maximale (' || r.capacity_max || ')',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  if not (r.equipment @> v_eq) then
    return jsonb_build_object(
      'status', 'refuse', 'code', 'equipement',
      'message', 'Équipement requis manquant dans cette salle',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  if r.status = 'maintenance' then
    return jsonb_build_object(
      'status', 'conflit', 'code', 'maintenance',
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
    insert into bookings(room_id, requester_id, start_at, end_at, purpose, usage, headcount, equipment, status, displaces_id, source, idempotency_key)
    values (p_room, me, p_start, p_end, p_purpose, p_usage, p_headcount, v_eq, 'arbitrage', v_first, p_source, p_idem)
    returning id into v_id;

    insert into notifications(user_id, title, body, booking_id)
      select b.requester_id,
             'Votre créneau est demandé par une réservation prioritaire',
             'Arbitrage en cours pour ' || r.code, v_id
      from bookings b
      where b.room_id = p_room
        and b.status in ('en_attente', 'confirmee')
        and b.start_at < p_end and b.end_at > p_start;

    perform notify_managers('Arbitrage requis', 'Salle ' || r.code, v_id);
    insert into audit_log(actor, action, entity, entity_id) values (me, 'arbitrage_demande', 'booking', v_id);

    return jsonb_build_object(
      'status', 'arbitrage', 'booking_id', v_id,
      'message', 'Créneau occupé par une réservation moins prioritaire : arbitrage demandé'
    );
  elsif n_conf > 0 then
    return jsonb_build_object(
      'status', 'conflit', 'code', 'occupe',
      'message', 'Salle déjà réservée sur ce créneau',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end if;

  v_status := case when v_role = 'etudiant' then 'en_attente' else 'confirmee' end;

  begin
    insert into bookings(room_id, requester_id, start_at, end_at, purpose, usage, headcount, equipment, status, source, idempotency_key)
    values (p_room, me, p_start, p_end, p_purpose, p_usage, p_headcount, v_eq, v_status, p_source, p_idem)
    returning id into v_id;
  exception when exclusion_violation then
    return jsonb_build_object(
      'status', 'conflit', 'code', 'occupe',
      'message', 'Salle déjà réservée sur ce créneau',
      'alternatives', find_alternatives(p_room, p_start, p_end, p_headcount, v_eq)
    );
  end;

  if v_status = 'en_attente' then
    perform notify_managers('Réservation à valider', 'Salle ' || r.code, v_id);
  end if;

  return jsonb_build_object(
    'status', v_status, 'booking_id', v_id,
    'message', case v_status when 'confirmee' then 'Réservation confirmée' else 'Demande envoyée, en attente de validation' end
  );
end $$;

create or replace function validate_booking(p_id bigint, p_approve boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_manager() then raise exception 'Droits insuffisants'; end if;
  update bookings
     set status = case when p_approve then 'confirmee' else 'refusee' end::booking_status,
         decision_reason = p_reason
   where id = p_id and status = 'en_attente';
  if not found then raise exception 'Réservation non en attente'; end if;
  insert into audit_log(actor, action, entity, entity_id, reason)
    values (auth.uid(), case when p_approve then 'validation' else 'refus' end, 'booking', p_id, p_reason);
end $$;

create or replace function resolve_arbitration(p_id bigint, p_approve boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if not is_manager() then raise exception 'Droits insuffisants'; end if;
  select * into b from bookings where id = p_id and status = 'arbitrage' for update;
  if not found then raise exception 'Pas d''arbitrage en cours'; end if;

  if p_approve then
    update bookings k
       set status = 'annulee',
           decision_reason = coalesce(p_reason, 'Déplacé : réservation prioritaire')
     where k.room_id = b.room_id
       and k.id <> b.id
       and k.status in ('en_attente', 'confirmee')
       and k.start_at < b.end_at and k.end_at > b.start_at;

    update bookings set status = 'confirmee', decision_reason = p_reason where id = p_id;
  else
    update bookings set status = 'refusee', decision_reason = p_reason where id = p_id;
  end if;

  insert into audit_log(actor, action, entity, entity_id, reason)
    values (auth.uid(), case when p_approve then 'arbitrage_accepte' else 'arbitrage_refuse' end, 'booking', p_id, p_reason);
end $$;

create or replace function cancel_booking(p_id bigint, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  update bookings
     set status = 'annulee', decision_reason = p_reason
   where id = p_id
     and status in ('en_attente', 'confirmee', 'arbitrage')
     and (requester_id = auth.uid() or is_manager());
  if not found then raise exception 'Annulation impossible'; end if;
  insert into audit_log(actor, action, entity, entity_id, reason)
    values (auth.uid(), 'annulation', 'booking', p_id, p_reason);
end $$;

-- --------------------------------------------------- maintenance (M4)
create or replace function report_breakdown(
  p_room int, p_description text,
  p_urgency urgency_level default 'normale', p_photos text[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t tickets;
begin
  if auth.uid() is null then raise exception 'Authentification requise'; end if;
  insert into tickets(room_id, reporter_id, description, urgency, photo_paths)
    values (p_room, auth.uid(), p_description, p_urgency, coalesce(p_photos, '{}'))
    returning * into t;

  insert into ticket_events(ticket_id, status, progress, note, actor)
    values (t.id, 'signale', 0, 'Panne signalée', auth.uid());

  perform notify(auth.uid(), 'Signalement reçu : ' || t.number, p_description, null, t.id);
  perform notify_managers('Nouvelle panne ' || t.number, p_description, null, t.id);

  return jsonb_build_object('ticket_id', t.id, 'number', t.number);
end $$;

create or replace function plan_intervention(
  p_ticket bigint, p_start timestamptz, p_end timestamptz,
  p_provider text, p_quote numeric default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
  b record;
  res jsonb := '[]'::jsonb;
  alt jsonb;
begin
  if my_role() <> 'ats' then raise exception 'Réservé au personnel ATS'; end if;

  update tickets
     set status = 'planifie', planned_start = p_start, planned_end = p_end,
         provider = p_provider, quote = p_quote
   where id = p_ticket
   returning * into t;
  if not found then raise exception 'Ticket introuvable'; end if;

  update rooms set status = 'maintenance' where id = t.room_id;

  insert into ticket_events(ticket_id, status, progress, note, actor)
    values (t.id, 'planifie', t.progress, 'Intervention planifiée (' || coalesce(p_provider, 'interne') || ')', auth.uid());

  perform notify(t.reporter_id, 'Intervention planifiée : ' || t.number, 'Prestataire : ' || coalesce(p_provider, 'interne'), null, t.id);

  for b in
    select * from bookings k
     where k.room_id = t.room_id
       and k.status in ('en_attente', 'confirmee')
       and k.start_at < p_end and k.end_at > p_start
  loop
    alt := find_alternatives(b.room_id, b.start_at, b.end_at, b.headcount, b.equipment);
    update bookings set flagged = true, flag_reason = 'Salle en maintenance (' || t.number || ')' where id = b.id;
    perform notify(b.requester_id, 'Votre réservation est impactée par une maintenance',
      'Des alternatives vous sont proposées dans l''application', b.id, t.id);
    res := res || jsonb_build_object('booking_id', b.id, 'alternatives', alt);
  end loop;

  insert into audit_log(actor, action, entity, entity_id)
    values (auth.uid(), 'intervention_planifiee', 'ticket', t.id);

  return jsonb_build_object('ticket', t.number, 'impacted', res);
end $$;

create or replace function update_ticket(
  p_ticket bigint, p_progress int, p_note text default null,
  p_status ticket_status default null, p_final_cost numeric default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
  v_status ticket_status;
begin
  if my_role() <> 'ats' then raise exception 'Réservé au personnel ATS'; end if;
  select * into t from tickets where id = p_ticket for update;
  if not found then raise exception 'Ticket introuvable'; end if;

  v_status := coalesce(
    p_status,
    case when p_progress >= 100 then 'resolu'
         when p_progress > 0 then 'en_cours'
         else t.status end::ticket_status
  );

  update tickets
     set progress = p_progress, status = v_status, final_cost = coalesce(p_final_cost, final_cost)
   where id = p_ticket;

  insert into ticket_events(ticket_id, status, progress, note, actor)
    values (p_ticket, v_status, p_progress, p_note, auth.uid());

  perform notify(t.reporter_id, 'Ticket ' || t.number || ' : ' || v_status::text || ' (' || p_progress || '%)', coalesce(p_note, ''), null, p_ticket);

  if v_status in ('resolu', 'clos') and not exists (
    select 1 from tickets x
     where x.room_id = t.room_id and x.id <> p_ticket and x.status in ('planifie', 'en_cours')
  ) then
    update rooms set status = 'disponible' where id = t.room_id;
  end if;
end $$;

-- --------------------------------------------- RLS (droits cote serveur)
alter table entities enable row level security;
alter table buildings enable row level security;
alter table profiles enable row level security;
alter table priority_rules enable row level security;
alter table rooms enable row level security;
alter table bookings enable row level security;
alter table notifications enable row level security;
alter table tickets enable row level security;
alter table ticket_events enable row level security;
alter table audit_log enable row level security;

create policy read_all on entities for select to authenticated using (true);
create policy read_all on buildings for select to authenticated using (true);
create policy read_all on profiles for select to authenticated using (true);
create policy read_all on priority_rules for select to authenticated using (true);
create policy read_all on rooms for select to authenticated using (true);
create policy read_all on bookings for select to authenticated using (true);
create policy ats_insert on rooms for insert to authenticated with check (my_role() = 'ats');
create policy ats_update on rooms for update to authenticated using (my_role() = 'ats');
create policy own_notifs on notifications for select to authenticated using (user_id = auth.uid());
create policy own_notifs_upd on notifications for update to authenticated using (user_id = auth.uid());
create policy read_tickets on tickets for select to authenticated using (reporter_id = auth.uid() or is_manager());
create policy read_events on ticket_events for select to authenticated using (
  exists (select 1 from tickets t where t.id = ticket_id and (t.reporter_id = auth.uid() or is_manager()))
);
create policy read_audit on audit_log for select to authenticated using (my_role() in ('rectorat', 'ats'));

grant execute on all functions in schema public to authenticated;
revoke execute on function notify(uuid, text, text, bigint, bigint), notify_managers(text, text, bigint, bigint)
  from authenticated, public;

-- ------------------------------------------------- realtime + storage
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table bookings, notifications, tickets, ticket_events, rooms;
  end if;
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict do nothing;
    create policy photos_upload on storage.objects for insert to authenticated with check (bucket_id = 'photos');
    create policy photos_read on storage.objects for select using (bucket_id = 'photos');
  end if;
end $$;
