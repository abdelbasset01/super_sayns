-- =====================================================================
-- 006_admin_override_and_ticket_queue.sql
-- 1. Separate admin check (chef_departement, rectorat) from ATS agents so
--    only admins can manually override ticket urgency.
-- 2. Sync priority_rank when an admin overrides urgency and record old/new
--    urgency + rank + actor + timestamp in audit_log.
-- 3. Allow admins (chef_departement, rectorat) to view the sorted ticket
--    queue and ticket details while keeping ATS scoped to specializations.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Admin helper & urgency -> canonical priority rank helper
-- ---------------------------------------------------------------------
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(my_role() in ('chef_departement', 'rectorat'), false) $$;

create or replace function urgency_default_rank(p_urgency urgency_level) returns int
language sql immutable as $$
  select case p_urgency
    when 'critique' then 1
    when 'haute'    then 3
    when 'normale'  then 6
    when 'faible'   then 8
  end
$$;

-- ---------------------------------------------------------------------
-- 2. Enforce admin-only urgency/rank mutation & full audit logging
-- ---------------------------------------------------------------------
create or replace function set_ticket_priority()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_rank int;
  v_urgency urgency_level;
  v_hours int;
  v_note text;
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

  -- UPDATE: only admins (chef_departement, rectorat) may change urgency or
  -- priority_rank. ATS agents and regular users cannot mutate them.
  if new.urgency is distinct from old.urgency
     or new.priority_rank is distinct from old.priority_rank then
    if not is_admin() then
      new.urgency := old.urgency;
      new.priority_rank := old.priority_rank;
      new.due_at := old.due_at;
    else
      if new.urgency is distinct from old.urgency
         and new.priority_rank is not distinct from old.priority_rank then
        new.priority_rank := urgency_default_rank(new.urgency);
      end if;

      v_note := nullif(btrim(coalesce(current_setting('app.override_reason', true), '')), '');

      insert into audit_log (actor, action, entity, entity_id, reason)
      values (
        auth.uid(),
        'override_urgency',
        'ticket',
        new.id,
        jsonb_strip_nulls(jsonb_build_object(
          'old', old.urgency::text,
          'new', new.urgency::text,
          'old_rank', old.priority_rank,
          'new_rank', new.priority_rank,
          'note', v_note
        ))::text
      );
    end if;
  end if;

  return new;
end $$;

-- ---------------------------------------------------------------------
-- 3. Admin-only override RPC (rejects ATS and regular users)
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
  v_new_rank int;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if not is_admin() then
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

  v_new_rank := urgency_default_rank(p_urgency);
  perform set_config('app.override_reason', coalesce(btrim(p_reason), ''), true);

  update tickets
     set urgency = p_urgency,
         priority_rank = v_new_rank
   where id = p_ticket_id
  returning * into t;

  perform set_config('app.override_reason', '', true);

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
-- 4. Queue & detail RPCs: ATS (scoped by specialization) + admins (all)
-- ---------------------------------------------------------------------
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
  v_role app_role := my_role();
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if v_role not in ('ats', 'chef_departement', 'rectorat') then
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
  left join maintenance_categories mc on mc.id = t.category_id
  join rooms r on r.id = t.room_id
  join buildings b on b.id = r.building_id
  join profiles rep on rep.id = t.reporter_id
  left join fixers f on f.id = t.assigned_fixer_id
  where (
      v_role <> 'ats'
      or exists (
        select 1 from ats_specializations spec
        where spec.category_id = mc.id
          and spec.user_id = auth.uid()
      )
    )
    and (p_category_id is null or t.category_id = p_category_id)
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
  v_role app_role := my_role();
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if v_role not in ('ats', 'chef_departement', 'rectorat') then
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
  left join maintenance_categories mc on mc.id = t.category_id
  join rooms r on r.id = t.room_id
  join buildings b on b.id = r.building_id
  join profiles rep on rep.id = t.reporter_id
  left join fixers f on f.id = t.assigned_fixer_id
  where t.id = p_ticket_id
    and (
      v_role <> 'ats'
      or exists (
        select 1 from ats_specializations spec
        where spec.category_id = mc.id
          and spec.user_id = auth.uid()
      )
    );

  return v_res;
end $$;

-- Allow chef_departement to read audit_log alongside rectorat and ats
drop policy if exists read_audit on audit_log;
create policy read_audit on audit_log
  for select to authenticated
  using (my_role() in ('rectorat', 'chef_departement', 'ats'));

-- Grants
grant execute on function
  is_admin(),
  urgency_default_rank(urgency_level)
to authenticated;
