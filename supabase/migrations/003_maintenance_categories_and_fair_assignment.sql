-- =====================================================================
-- 003_maintenance_categories_and_fair_assignment.sql
-- Maintenance categories, ATS specializations, fixers (3-10/category),
-- persistent fair cycle-based assignment with category row locks,
-- server-side category scoping, and private photo storage.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Categories, Fixers, ATS Specializations & Assignment History
-- ---------------------------------------------------------------------
create table if not exists maintenance_categories (
  id serial primary key,
  code text not null unique,
  name_fr text not null,
  name_en text not null,
  current_cycle int not null default 1 check (current_cycle >= 1),
  created_at timestamptz not null default now()
);

create table if not exists fixers (
  id serial primary key,
  category_id int not null references maintenance_categories(id) on delete restrict,
  full_name text not null,
  phone text,
  active boolean not null default true,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists fixers_category_active_idx
  on fixers (category_id, active) where deleted_at is null;

create table if not exists ats_specializations (
  user_id uuid not null references profiles(id) on delete cascade,
  category_id int not null references maintenance_categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, category_id)
);

alter table tickets
  add column if not exists category_id int references maintenance_categories(id),
  add column if not exists assigned_fixer_id int references fixers(id),
  add column if not exists assigned_at timestamptz,
  add column if not exists idempotency_key text unique;

create index if not exists tickets_category_status_idx
  on tickets (category_id, status, created_at desc);

create table if not exists fixer_assignment_history (
  id bigserial primary key,
  ticket_id bigint not null unique references tickets(id) on delete cascade,
  category_id int not null references maintenance_categories(id),
  fixer_id int not null references fixers(id),
  cycle_number int not null check (cycle_number >= 1),
  assigned_at timestamptz not null default now()
);

create index if not exists fixer_history_cat_cycle_idx
  on fixer_assignment_history (category_id, cycle_number, fixer_id);

-- ---------------------------------------------------------------------
-- 2. Seed the 8 Maintenance Categories & Fixers (3 to 5 per category)
-- ---------------------------------------------------------------------
insert into maintenance_categories (code, name_fr, name_en)
values
  ('electrical',        'Électricité & Éclairage',              'Electrical Maintenance'),
  ('hvac',              'Climatisation & CVC',                  'HVAC Technician'),
  ('audiovisual',       'Audiovisuel & Multimédia',             'Audiovisual (AV)'),
  ('it_network',        'Informatique & Réseau',                'IT & Network'),
  ('locks_access',      'Serrurerie & Contrôle d''accès',       'Locksmith & Access Control'),
  ('carpentry_glazing', 'Menuiserie, Mobilier & Vitrerie',      'Carpenter & Glazier'),
  ('building_plumbing', 'Bâtiment, Murs, Sols & Plomberie',     'Mason, Painter & Plumber'),
  ('lab_sports',        'Équipements Labos & Sport',            'Lab & Sports Equipment')
on conflict (code) do nothing;

insert into fixers (category_id, full_name, phone)
select mc.id, v.full_name, v.phone
from (values
  -- Electrical (4 fixers)
  ('electrical', 'Sofiane Berkane',   '+213 550 11 01 01'),
  ('electrical', 'Yacine Haddad',     '+213 550 11 01 02'),
  ('electrical', 'Karim Rahmani',     '+213 550 11 01 03'),
  ('electrical', 'Walid Benmansour',  '+213 550 11 01 04'),
  -- HVAC (4 fixers)
  ('hvac', 'Nabil Ouali',             '+213 550 12 02 01'),
  ('hvac', 'Mourad Khelifi',          '+213 550 12 02 02'),
  ('hvac', 'Samir Toumi',             '+213 550 12 02 03'),
  ('hvac', 'Hichem Meziane',          '+213 550 12 02 04'),
  -- Audiovisual (3 fixers)
  ('audiovisual', 'Farid Mansour',    '+213 550 13 03 01'),
  ('audiovisual', 'Riad Bouzid',      '+213 550 13 03 02'),
  ('audiovisual', 'Amine Cherif',     '+213 550 13 03 03'),
  -- IT & Network (4 fixers)
  ('it_network', 'Tarek Boudiaf',     '+213 550 14 04 01'),
  ('it_network', 'Nassim Ferhat',     '+213 550 14 04 02'),
  ('it_network', 'Lyes Amrani',       '+213 550 14 04 03'),
  ('it_network', 'Bilal Belkacem',    '+213 550 14 04 04'),
  -- Locksmith & Access (3 fixers)
  ('locks_access', 'Hakim Saidi',     '+213 550 15 05 01'),
  ('locks_access', 'Mounir Ziani',    '+213 550 15 05 02'),
  ('locks_access', 'Reda Kaci',       '+213 550 15 05 03'),
  -- Carpenter & Glazier (4 fixers)
  ('carpentry_glazing', 'Djamel Aissaoui', '+213 550 16 06 01'),
  ('carpentry_glazing', 'Rachid Brahimi',  '+213 550 16 06 02'),
  ('carpentry_glazing', 'Fethi Merabet',   '+213 550 16 06 03'),
  ('carpentry_glazing', 'Salim Benali',    '+213 550 16 06 04'),
  -- Building & Plumbing (4 fixers)
  ('building_plumbing', 'Kamel Hamidi',    '+213 550 17 07 01'),
  ('building_plumbing', 'Lotfi Guerfi',    '+213 550 17 07 02'),
  ('building_plumbing', 'Youcef Larbi',    '+213 550 17 07 03'),
  ('building_plumbing', 'Adel Mokhtar',    '+213 550 17 07 04'),
  -- Lab & Sports Equipment (3 fixers)
  ('lab_sports', 'Mehdi Boukhalfa',   '+213 550 18 08 01'),
  ('lab_sports', 'Zaki Benyelles',    '+213 550 18 08 02'),
  ('lab_sports', 'Idir Taleb',        '+213 550 18 08 03')
) as v(cat_code, full_name, phone)
join maintenance_categories mc on mc.code = v.cat_code
where not exists (
  select 1 from fixers f where f.category_id = mc.id and f.full_name = v.full_name
);

-- Default specialization for existing demo ATS accounts (first 4 categories)
insert into ats_specializations (user_id, category_id)
select p.id, mc.id
from profiles p
cross join maintenance_categories mc
where p.role = 'ats'
  and mc.code in ('electrical', 'hvac', 'audiovisual', 'it_network')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 3. Fair Fixer Assignment Function (Transaction + Category Row Lock)
-- ---------------------------------------------------------------------
create or replace function assign_fixer_for_ticket(p_ticket_id bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_ticket tickets;
  v_cat maintenance_categories;
  v_existing fixer_assignment_history;
  v_fixer fixers;
  v_cycle int;
  v_active_count int;
begin
  select * into v_ticket from tickets where id = p_ticket_id for update;
  if not found then
    raise exception 'Ticket introuvable';
  end if;

  -- Idempotency check 1: ticket already assigned
  if v_ticket.assigned_fixer_id is not null then
    select * into v_fixer from fixers where id = v_ticket.assigned_fixer_id;
    select * into v_existing from fixer_assignment_history where ticket_id = v_ticket.id;
    return jsonb_build_object(
      'assigned', true,
      'idempotent_replay', true,
      'fixer_id', v_ticket.assigned_fixer_id,
      'fixer_name', v_fixer.full_name,
      'cycle_number', v_existing.cycle_number
    );
  end if;

  -- Idempotency check 2: history row already exists
  select * into v_existing from fixer_assignment_history where ticket_id = v_ticket.id;
  if found then
    select * into v_fixer from fixers where id = v_existing.fixer_id;
    update tickets
       set assigned_fixer_id = v_existing.fixer_id,
           assigned_at = coalesce(assigned_at, v_existing.assigned_at)
     where id = v_ticket.id;
    return jsonb_build_object(
      'assigned', true,
      'idempotent_replay', true,
      'fixer_id', v_existing.fixer_id,
      'fixer_name', v_fixer.full_name,
      'cycle_number', v_existing.cycle_number
    );
  end if;

  if v_ticket.category_id is null then
    return jsonb_build_object('assigned', false, 'status', 'pending_assignment', 'reason', 'no_category');
  end if;

  -- Serialize concurrent reports in the same category with a row lock
  select * into v_cat
    from maintenance_categories
   where id = v_ticket.category_id
   for update;

  select count(*) into v_active_count
    from fixers
   where category_id = v_cat.id
     and active = true
     and deleted_at is null;

  -- Edge case: no active fixers -> ticket stays pending assignment
  if v_active_count = 0 then
    return jsonb_build_object('assigned', false, 'status', 'pending_assignment', 'reason', 'no_active_fixers');
  end if;

  v_cycle := v_cat.current_cycle;

  -- Pick randomly among active fixers NOT yet assigned in the current cycle
  -- (newly added fixers have no row in v_cycle, so they are eligible immediately;
  --  soft-deleted fixers are excluded while their history remains intact)
  select f.* into v_fixer
    from fixers f
   where f.category_id = v_cat.id
     and f.active = true
     and f.deleted_at is null
     and not exists (
       select 1
         from fixer_assignment_history h
        where h.category_id = v_cat.id
          and h.cycle_number = v_cycle
          and h.fixer_id = f.id
     )
   order by random()
   limit 1;

  -- All active fixers assigned at least once in current cycle -> start new cycle
  if not found then
    v_cycle := v_cycle + 1;
    update maintenance_categories
       set current_cycle = v_cycle
     where id = v_cat.id;

    select f.* into v_fixer
      from fixers f
     where f.category_id = v_cat.id
       and f.active = true
       and f.deleted_at is null
     order by random()
     limit 1;
  end if;

  insert into fixer_assignment_history (ticket_id, category_id, fixer_id, cycle_number)
  values (v_ticket.id, v_cat.id, v_fixer.id, v_cycle);

  update tickets
     set assigned_fixer_id = v_fixer.id,
         assigned_at = now()
   where id = v_ticket.id;

  insert into ticket_events (ticket_id, status, progress, note)
  values (
    v_ticket.id,
    v_ticket.status,
    v_ticket.progress,
    'Intervenant assigné automatiquement : ' || v_fixer.full_name || ' (cycle ' || v_cycle || ')'
  );

  return jsonb_build_object(
    'assigned', true,
    'idempotent_replay', false,
    'fixer_id', v_fixer.id,
    'fixer_name', v_fixer.full_name,
    'cycle_number', v_cycle
  );
end $$;

revoke execute on function assign_fixer_for_ticket(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4. Update report_breakdown (backward-compatible additive params)
-- ---------------------------------------------------------------------
create or replace function report_breakdown(
  p_room int,
  p_description text,
  p_urgency urgency_level default 'normale',
  p_photos text[] default '{}',
  p_category_id int default null,
  p_idem text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
  v_assign jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  if p_idem is not null then
    select * into t from tickets where idempotency_key = p_idem;
    if found then
      v_assign := case
        when t.category_id is not null then assign_fixer_for_ticket(t.id)
        else jsonb_build_object('assigned', false, 'status', 'pending_assignment')
      end;
      return jsonb_build_object(
        'ticket_id', t.id,
        'number', t.number,
        'idempotent_replay', true,
        'assignment', v_assign
      );
    end if;
  end if;

  if p_category_id is not null and not exists (
    select 1 from maintenance_categories where id = p_category_id
  ) then
    raise exception 'Catégorie de maintenance introuvable';
  end if;

  insert into tickets (
    room_id, reporter_id, description, urgency, photo_paths, category_id, idempotency_key
  )
  values (
    p_room, auth.uid(), p_description, p_urgency, coalesce(p_photos, '{}'), p_category_id, p_idem
  )
  returning * into t;

  insert into ticket_events (ticket_id, status, progress, note, actor)
  values (t.id, 'signale', 0, 'Panne signalée', auth.uid());

  v_assign := case
    when p_category_id is not null then assign_fixer_for_ticket(t.id)
    else jsonb_build_object('assigned', false, 'status', 'pending_assignment')
  end;

  perform notify(auth.uid(), 'Signalement reçu : ' || t.number, p_description, null, t.id);

  -- Notify only ATS users specialized in this category (or all ATS if uncategorized) + chef_departement
  insert into notifications (user_id, title, body, ticket_id)
  select p.id, 'Nouvelle panne ' || t.number, p_description, t.id
  from profiles p
  where (
    p.role = 'ats' and (
      p_category_id is null
      or exists (
        select 1 from ats_specializations s
        where s.user_id = p.id and s.category_id = p_category_id
      )
    )
  ) or (
    p.role = 'chef_departement'
    and p.entity_id = (select r.entity_id from rooms r where r.id = p_room)
  );

  return jsonb_build_object(
    'ticket_id', t.id,
    'number', t.number,
    'idempotent_replay', false,
    'assignment', v_assign
  );
end $$;

-- ---------------------------------------------------------------------
-- 5. Server-side ATS Category Scoping & Read RPCs
-- ---------------------------------------------------------------------
create or replace function get_my_profile()
returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null else (
    select jsonb_build_object(
      'id', p.id,
      'full_name', p.full_name,
      'role', p.role,
      'entity_id', p.entity_id,
      'department', coalesce(e.name, ''),
      'specializations', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', mc.id,
          'code', mc.code,
          'name_fr', mc.name_fr,
          'name_en', mc.name_en
        ) order by mc.id)
        from ats_specializations s
        join maintenance_categories mc on mc.id = s.category_id
        where s.user_id = p.id
      ), '[]'::jsonb)
    )
    from profiles p
    left join entities e on e.id = p.entity_id
    where p.id = auth.uid()
  ) end
$$;

create or replace function list_maintenance_categories()
returns table (id int, code text, name_fr text, name_en text)
language sql stable security definer set search_path = public as $$
  select id, code, name_fr, name_en
  from maintenance_categories
  order by id
$$;

create or replace function list_ats_breakdowns(
  p_category_id int default null,
  p_status ticket_status default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_assigned text default 'all',
  p_location text default null
)
returns table (
  ticket_id bigint,
  ticket_number text,
  status ticket_status,
  urgency urgency_level,
  progress int,
  description text,
  category_id int,
  category_code text,
  category_name_fr text,
  category_name_en text,
  room_id int,
  room_code text,
  building_name text,
  room_level int,
  reporter_id uuid,
  reporter_name text,
  reporter_role app_role,
  assigned_fixer_id int,
  assigned_fixer_name text,
  assigned_at timestamptz,
  photo_paths text[],
  created_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
declare
  v_loc text := nullif(btrim(coalesce(p_location, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if my_role() <> 'ats' then
    raise exception 'Accès refusé';
  end if;

  return query
  select
    t.id as ticket_id,
    t.number as ticket_number,
    t.status,
    t.urgency,
    t.progress,
    t.description,
    mc.id as category_id,
    mc.code as category_code,
    mc.name_fr as category_name_fr,
    mc.name_en as category_name_en,
    r.id as room_id,
    r.code as room_code,
    b.name as building_name,
    r.level as room_level,
    t.reporter_id,
    rep.full_name as reporter_name,
    rep.role as reporter_role,
    t.assigned_fixer_id,
    f.full_name as assigned_fixer_name,
    t.assigned_at,
    t.photo_paths,
    t.created_at
  from tickets t
  join maintenance_categories mc on mc.id = t.category_id
  join ats_specializations spec
    on spec.category_id = mc.id
   and spec.user_id = auth.uid()
  join rooms r on r.id = t.room_id
  join buildings b on b.id = r.building_id
  join profiles rep on rep.id = t.reporter_id
  left join fixers f on f.id = t.assigned_fixer_id
  where (p_category_id is null or t.category_id = p_category_id)
    and (p_status is null or t.status = p_status)
    and (p_from is null or t.created_at >= p_from)
    and (p_to is null or t.created_at <= p_to)
    and (
      coalesce(p_assigned, 'all') = 'all'
      or (p_assigned = 'assigned' and t.assigned_fixer_id is not null)
      or (p_assigned = 'unassigned' and t.assigned_fixer_id is null)
    )
    and (
      v_loc is null
      or r.code ilike '%' || v_loc || '%'
      or b.name ilike '%' || v_loc || '%'
    )
  order by t.created_at desc, t.id desc;
end $$;

create or replace function get_ats_breakdown_detail(p_ticket_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_res jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if my_role() <> 'ats' then
    return null;
  end if;

  select jsonb_build_object(
    'ticket_id', t.id,
    'ticket_number', t.number,
    'status', t.status,
    'urgency', t.urgency,
    'progress', t.progress,
    'description', t.description,
    'category_id', mc.id,
    'category_code', mc.code,
    'category_name_fr', mc.name_fr,
    'category_name_en', mc.name_en,
    'room_id', r.id,
    'room_code', r.code,
    'building_name', b.name,
    'room_level', r.level,
    'reporter_name', rep.full_name,
    'reporter_role', rep.role,
    'assigned_fixer_id', t.assigned_fixer_id,
    'assigned_fixer_name', f.full_name,
    'assigned_at', t.assigned_at,
    'photo_paths', t.photo_paths,
    'created_at', t.created_at,
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', te.id,
        'status', te.status,
        'progress', te.progress,
        'note', te.note,
        'created_at', te.created_at
      ) order by te.created_at asc)
      from ticket_events te
      where te.ticket_id = t.id
    ), '[]'::jsonb)
  )
  into v_res
  from tickets t
  join maintenance_categories mc on mc.id = t.category_id
  join ats_specializations spec
    on spec.category_id = mc.id
   and spec.user_id = auth.uid()
  join rooms r on r.id = t.room_id
  join buildings b on b.id = r.building_id
  join profiles rep on rep.id = t.reporter_id
  left join fixers f on f.id = t.assigned_fixer_id
  where t.id = p_ticket_id;

  return v_res;
end $$;

create or replace function get_my_breakdowns()
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id,
    'ticket_number', t.number,
    'room', t.room_id,
    'room_code', r.code,
    'room_label', r.code || ', ' || b.name || ', étage ' || r.level,
    'category_id', mc.id,
    'category_name_fr', mc.name_fr,
    'assigned_fixer_name', f.full_name,
    'description', t.description,
    'urgency', initcap(t.urgency::text),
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
        'note', te.note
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

-- Helper for server-side photo access check (used by RLS & signed-URL endpoint)
create or replace function can_access_ticket_photo(p_object_path text)
returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1
    from tickets t
    where p_object_path = any(t.photo_paths)
      and (
        t.reporter_id = auth.uid()
        or my_role() in ('chef_departement', 'rectorat')
        or (
          my_role() = 'ats'
          and exists (
            select 1 from ats_specializations s
            where s.user_id = auth.uid() and s.category_id = t.category_id
          )
        )
      )
  )
$$;

-- ---------------------------------------------------------------------
-- 6. RLS & Private Storage Enforcement
-- ---------------------------------------------------------------------
alter table maintenance_categories enable row level security;
alter table fixers enable row level security;
alter table ats_specializations enable row level security;
alter table fixer_assignment_history enable row level security;

drop policy if exists read_categories on maintenance_categories;
create policy read_categories on maintenance_categories
  for select to authenticated using (true);

drop policy if exists read_fixers on fixers;
create policy read_fixers on fixers
  for select to authenticated using (is_manager());

drop policy if exists read_own_specs on ats_specializations;
create policy read_own_specs on ats_specializations
  for select to authenticated using (user_id = auth.uid() or my_role() = 'rectorat');

drop policy if exists read_fixer_history on fixer_assignment_history;
create policy read_fixer_history on fixer_assignment_history
  for select to authenticated using (
    my_role() = 'rectorat'
    or (
      my_role() = 'ats' and exists (
        select 1 from ats_specializations s
        where s.user_id = auth.uid() and s.category_id = category_id
      )
    )
  );

drop policy if exists read_tickets on tickets;
create policy read_tickets on tickets
  for select to authenticated using (
    reporter_id = auth.uid()
    or my_role() in ('chef_departement', 'rectorat')
    or (
      my_role() = 'ats'
      and exists (
        select 1 from ats_specializations s
        where s.user_id = auth.uid() and s.category_id = category_id
      )
    )
  );

drop policy if exists read_events on ticket_events;
create policy read_events on ticket_events
  for select to authenticated using (
    exists (
      select 1 from tickets t
      where t.id = ticket_id
        and (
          t.reporter_id = auth.uid()
          or my_role() in ('chef_departement', 'rectorat')
          or (
            my_role() = 'ats'
            and exists (
              select 1 from ats_specializations s
              where s.user_id = auth.uid() and s.category_id = t.category_id
            )
          )
        )
    )
  );

grant execute on function
  get_my_profile(),
  list_maintenance_categories(),
  list_ats_breakdowns(int, ticket_status, timestamptz, timestamptz, text, text),
  get_ats_breakdown_detail(bigint),
  get_my_breakdowns(),
  can_access_ticket_photo(text)
to authenticated;

-- Lock down photos bucket: private + access-checked reads only
do $$ begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets set public = false where id = 'photos';
    drop policy if exists photos_read on storage.objects;
    create policy photos_read on storage.objects
      for select to authenticated
      using (bucket_id = 'photos' and can_access_ticket_photo(name));
  end if;
end $$;
