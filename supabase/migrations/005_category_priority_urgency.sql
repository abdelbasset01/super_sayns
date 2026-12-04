-- =====================================================================
-- 005_category_priority_urgency.sql
-- Category-driven, server-computed ticket urgency / priority / due date.
--
-- Single source of truth: maintenance_categories.priority_rank,
-- default_urgency, target_response_hours.
--
-- Ranks:
--   electrical        1  critique
--   locks_access      2  critique
--   building_plumbing 3  haute
--   hvac              4  haute
--   lab_sports        5  haute
--   audiovisual       6  normale
--   it_network        7  normale
--   carpentry_glazing 8  faible
--
-- Target response: critique immediate, haute same day, normale <= 3 days,
-- faible <= 7 days. Carpentry + "broken glass / safety hazard" escalates to
-- critique / rank 1 / immediate.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Category configuration (single source of truth)
-- ---------------------------------------------------------------------
alter table maintenance_categories
  add column if not exists priority_rank int,
  add column if not exists default_urgency urgency_level,
  add column if not exists target_response_hours int;

update maintenance_categories mc
   set priority_rank = v.rank,
       default_urgency = v.urg::urgency_level,
       target_response_hours = v.hours
  from (values
    ('electrical',        1, 'critique',   0),
    ('locks_access',      2, 'critique',   0),
    ('building_plumbing', 3, 'haute',     24),
    ('hvac',              4, 'haute',     24),
    ('lab_sports',        5, 'haute',     24),
    ('audiovisual',       6, 'normale',   72),
    ('it_network',        7, 'normale',   72),
    ('carpentry_glazing', 8, 'faible',   168)
  ) as v(code, rank, urg, hours)
 where mc.code = v.code;

-- Any extra/local category still gets a safe fallback.
update maintenance_categories
   set priority_rank = coalesce(priority_rank, 99),
       default_urgency = coalesce(default_urgency, 'normale'::urgency_level),
       target_response_hours = coalesce(target_response_hours, 72)
 where priority_rank is null
    or default_urgency is null
    or target_response_hours is null;

alter table maintenance_categories
  alter column priority_rank set not null,
  alter column default_urgency set not null,
  alter column target_response_hours set not null;

create index if not exists maintenance_categories_priority_idx
  on maintenance_categories (priority_rank asc);

-- ---------------------------------------------------------------------
-- 2. Ticket columns
-- ---------------------------------------------------------------------
alter table tickets
  add column if not exists priority_rank int,
  add column if not exists due_at timestamptz,
  add column if not exists safety_hazard boolean not null default false;

-- Best-effort category inference for legacy tickets created before 003.
update tickets t
   set category_id = case
     when t.description ilike '%climatis%'
       or t.description ilike '%chauffage%'
       or t.description ilike '%cvc%'
       then (select id from maintenance_categories where code = 'hvac')
     when t.description ilike '%fuite%'
       or t.description ilike '%plomberie%'
       or t.description ilike '%plafond%'
       or t.description ilike '%eau%'
       then (select id from maintenance_categories where code = 'building_plumbing')
     when t.description ilike '%réseau%'
       or t.description ilike '%reseau%'
       or t.description ilike '%prise%'
       or t.description ilike '%wifi%'
       or t.description ilike '%informatique%'
       then (select id from maintenance_categories where code = 'it_network')
     when t.description ilike '%projecteur%'
       or t.description ilike '%projection%'
       or t.description ilike '%micro%'
       or t.description ilike '%audio%'
       or t.description ilike '%son%'
       then (select id from maintenance_categories where code = 'audiovisual')
     when t.description ilike '%serrure%'
       or t.description ilike '%clé%'
       or t.description ilike '%cle%'
       or t.description ilike '%accès%'
       or t.description ilike '%acces%'
       then (select id from maintenance_categories where code = 'locks_access')
     when t.description ilike '%vitre%'
       or t.description ilike '%verre%'
       or t.description ilike '%fenêtre%'
       or t.description ilike '%fenetre%'
       or t.description ilike '%chaise%'
       or t.description ilike '%tableau%'
       or t.description ilike '%mobilier%'
       then (select id from maintenance_categories where code = 'carpentry_glazing')
     when t.description ilike '%éclairage%'
       or t.description ilike '%eclairage%'
       or t.description ilike '%électric%'
       or t.description ilike '%electric%'
       or t.description ilike '%luminaire%'
       then (select id from maintenance_categories where code = 'electrical')
     when t.description ilike '%labo%'
       or t.description ilike '%hotte%'
       or t.description ilike '%sport%'
       or t.description ilike '%équipement%'
       or t.description ilike '%equipement%'
       then (select id from maintenance_categories where code = 'lab_sports')
     else t.category_id
   end
 where t.category_id is null;

-- Backfill priority/urgency/due date from category.
update tickets t
   set priority_rank = coalesce(mc.priority_rank, 99),
       urgency = case
         when t.safety_hazard and mc.code = 'carpentry_glazing'
           then 'critique'::urgency_level
         else coalesce(mc.default_urgency, 'normale'::urgency_level)
       end,
       due_at = t.created_at + make_interval(
         hours => case
           when t.safety_hazard and mc.code = 'carpentry_glazing' then 0
           else coalesce(mc.target_response_hours, 72)
         end
       )
  from maintenance_categories mc
 where mc.id = t.category_id;

-- Uncategorised legacy rows: keep them at the back of the queue.
update tickets
   set priority_rank = 99,
       due_at = created_at + interval '72 hours'
 where priority_rank is null
    or due_at is null;

alter table tickets
  alter column priority_rank set not null;

create index if not exists tickets_priority_due_idx
  on tickets (priority_rank asc, created_at asc, id asc);

-- ---------------------------------------------------------------------
-- 3. Server-side computation (ignores any client-sent urgency)
-- ---------------------------------------------------------------------
create or replace function set_ticket_priority()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_rank int;
  v_urgency urgency_level;
  v_hours int;
begin
  if tg_op = 'INSERT' then
    if new.category_id is not null then
      select mc.code, mc.priority_rank, mc.default_urgency, mc.target_response_hours
        into v_code, v_rank, v_urgency, v_hours
        from maintenance_categories mc
       where mc.id = new.category_id;
    end if;

    if v_rank is null then
      v_rank := 99;
      v_urgency := 'normale';
      v_hours := 72;
    end if;

    -- Carpenter & Glazier safety exception: only escalates.
    if coalesce(new.safety_hazard, false) and v_code = 'carpentry_glazing' then
      v_urgency := 'critique';
      v_rank := 1;
      v_hours := 0;
    end if;

    new.urgency := v_urgency;
    new.priority_rank := v_rank;
    new.due_at := coalesce(new.created_at, now())
      + make_interval(hours => v_hours);
    return new;
  end if;

  -- UPDATE: nobody but a manager may change urgency; every manager change
  -- is written to the audit log with old/new values.
  if new.urgency is distinct from old.urgency then
    if not is_manager() then
      new.urgency := old.urgency;
      new.priority_rank := old.priority_rank;
    else
      insert into audit_log (actor, action, entity, entity_id, reason)
      values (
        auth.uid(),
        'override_urgency',
        'ticket',
        new.id,
        jsonb_build_object(
          'old', old.urgency::text,
          'new', new.urgency::text,
          'priority_rank', old.priority_rank
        )::text
      );
    end if;
  end if;

  return new;
end $$;

drop trigger if exists trg_set_ticket_priority on tickets;
create trigger trg_set_ticket_priority
  before insert or update on tickets
  for each row execute function set_ticket_priority();

-- ---------------------------------------------------------------------
-- 4. report_breakdown: urgency no longer accepted, safety flag added
-- ---------------------------------------------------------------------
drop function if exists report_breakdown(int, text, urgency_level, text[]);
drop function if exists report_breakdown(int, text, urgency_level, text[], int, text);

create or replace function report_breakdown(
  p_room int,
  p_description text,
  -- Legacy parameter kept so old clients do not break. It is ignored:
  -- urgency is always computed from the category server-side.
  p_urgency urgency_level default 'normale',
  p_photos text[] default '{}',
  p_category_id int default null,
  p_idem text default null,
  p_safety_hazard boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
  v_assign jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  if my_role() = 'ats' then
    raise exception 'Le personnel ATS ne peut pas signaler de panne';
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
        'urgency', initcap(t.urgency::text),
        'urgency_code', t.urgency,
        'priority_rank', t.priority_rank,
        'due_at', t.due_at,
        'safety_hazard', t.safety_hazard,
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
    room_id, reporter_id, description, photo_paths,
    category_id, idempotency_key, safety_hazard
  )
  values (
    p_room, auth.uid(), p_description, coalesce(p_photos, '{}'),
    p_category_id, p_idem, coalesce(p_safety_hazard, false)
  )
  returning * into t;

  insert into ticket_events (ticket_id, status, progress, note, actor)
  values (t.id, 'signale', 0, 'Panne signalée', auth.uid());

  v_assign := case
    when p_category_id is not null then assign_fixer_for_ticket(t.id)
    else jsonb_build_object('assigned', false, 'status', 'pending_assignment')
  end;

  perform notify(auth.uid(), 'Signalement reçu : ' || t.number, p_description, null, t.id);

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
    'urgency', initcap(t.urgency::text),
    'urgency_code', t.urgency,
    'priority_rank', t.priority_rank,
    'due_at', t.due_at,
    'safety_hazard', t.safety_hazard,
    'idempotent_replay', false,
    'assignment', v_assign
  );
end $$;

-- ---------------------------------------------------------------------
-- 5. Manager-only urgency override (audited by the trigger above)
-- ---------------------------------------------------------------------
create or replace function override_ticket_urgency(
  p_ticket_id bigint,
  p_urgency urgency_level,
  p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
  v_old urgency_level;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if not is_manager() then
    raise exception 'Accès refusé : réservé aux administrateurs';
  end if;

  select * into t from tickets where id = p_ticket_id for update;
  if not found then
    raise exception 'Ticket introuvable';
  end if;

  v_old := t.urgency;
  if v_old = p_urgency then
    return jsonb_build_object(
      'changed', false,
      'urgency', initcap(p_urgency::text),
      'urgency_code', p_urgency,
      'priority_rank', t.priority_rank,
      'due_at', t.due_at
    );
  end if;

  update tickets set urgency = p_urgency where id = p_ticket_id
  returning * into t;

  insert into ticket_events (ticket_id, status, progress, note, actor)
  values (
    p_ticket_id, t.status, t.progress,
    'Urgence modifiée par un administrateur : ' || v_old::text || ' → ' || p_urgency::text
      || coalesce(' (' || nullif(btrim(p_reason), '') || ')', ''),
    auth.uid()
  );

  return jsonb_build_object(
    'changed', true,
    'old', initcap(v_old::text),
    'old_code', v_old,
    'urgency', initcap(t.urgency::text),
    'urgency_code', t.urgency,
    'priority_rank', t.priority_rank,
    'due_at', t.due_at
  );
end $$;

-- ---------------------------------------------------------------------
-- 6. Read RPCs: expose priority/due date, sort by priority then oldest
-- ---------------------------------------------------------------------
drop function if exists list_maintenance_categories();

create or replace function list_maintenance_categories()
returns table (
  id int,
  code text,
  name_fr text,
  name_en text,
  priority_rank int,
  default_urgency urgency_level,
  target_response_hours int
)
language sql stable security definer set search_path = public as $$
  select id, code, name_fr, name_en,
         priority_rank, default_urgency, target_response_hours
  from maintenance_categories
  order by priority_rank asc, id asc
$$;

drop function if exists list_ats_breakdowns(int, ticket_status, timestamptz, timestamptz, text, text);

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
  priority_rank int,
  due_at timestamptz,
  safety_hazard boolean,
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
    t.priority_rank,
    t.due_at,
    t.safety_hazard,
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
  order by t.priority_rank asc, t.created_at asc, t.id asc;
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
    'priority_rank', t.priority_rank,
    'due_at', t.due_at,
    'safety_hazard', t.safety_hazard,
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
    'urgency_code', t.urgency,
    'priority_rank', t.priority_rank,
    'due_at', t.due_at,
    'safety_hazard', t.safety_hazard,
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

-- ---------------------------------------------------------------------
-- 7. Grants
-- ---------------------------------------------------------------------
revoke execute on function report_breakdown(int, text, urgency_level, text[], int, text, boolean)
  from public, anon;
grant execute on function report_breakdown(int, text, urgency_level, text[], int, text, boolean)
  to authenticated;

revoke execute on function override_ticket_urgency(bigint, urgency_level, text)
  from public, anon;
grant execute on function override_ticket_urgency(bigint, urgency_level, text)
  to authenticated;

grant execute on function
  list_maintenance_categories(),
  list_ats_breakdowns(int, ticket_status, timestamptz, timestamptz, text, text),
  get_ats_breakdown_detail(bigint),
  get_my_breakdowns()
to authenticated;
