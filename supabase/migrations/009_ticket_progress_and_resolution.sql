-- =====================================================================
-- 009_ticket_progress_and_resolution.sql
-- Hardens update_ticket RPC (returns JSONB, validates ATS specialization
-- scope, progress 0..100, final_cost >= 0, syncs 100% on resolu/clos,
-- restores room to disponible, logs to audit_log) and exposes final_cost
-- in read RPCs.
-- =====================================================================

-- 1. Update update_ticket RPC to return jsonb & enforce scope/validation
drop function if exists update_ticket(bigint, int, text, ticket_status, numeric);

create or replace function update_ticket(
  p_ticket bigint,
  p_progress int,
  p_note text default null,
  p_status ticket_status default null,
  p_final_cost numeric default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
  v_status ticket_status;
  v_progress int;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if my_role() <> 'ats' then
    raise exception 'Réservé au personnel ATS';
  end if;
  if p_progress is null or p_progress < 0 or p_progress > 100 then
    raise exception 'La progression doit être comprise entre 0 et 100 %%';
  end if;
  if p_final_cost is not null and p_final_cost < 0 then
    raise exception 'Le coût final ne peut pas être négatif';
  end if;

  select * into t from tickets where id = p_ticket for update;
  if not found then
    raise exception 'Ticket introuvable';
  end if;
  if t.status = 'clos' then
    raise exception 'Ce ticket est déjà clôturé';
  end if;
  if not ats_matches_category(auth.uid(), t.category_id) then
    raise exception 'Accès refusé : catégorie hors de vos spécialités';
  end if;

  v_status := coalesce(
    p_status,
    case
      when p_progress >= 100 then 'resolu'
      when p_progress > 0 then 'en_cours'
      else t.status
    end::ticket_status
  );

  v_progress := case
    when v_status in ('resolu', 'clos') then 100
    else p_progress
  end;

  update tickets
     set progress = v_progress,
         status = v_status,
         final_cost = coalesce(p_final_cost, final_cost)
   where id = p_ticket
   returning * into t;

  insert into ticket_events(ticket_id, status, progress, note, actor)
  values (
    p_ticket,
    v_status,
    v_progress,
    coalesce(
      v_note,
      case v_status
        when 'resolu' then 'Intervention terminée (100 %)'
        when 'clos' then 'Ticket clôturé (100 %)'
        when 'en_cours' then 'Intervention en cours (' || v_progress || ' %)'
        else 'Mise à jour (' || v_progress || ' %)'
      end
    ),
    auth.uid()
  );

  perform notify(
    t.reporter_id,
    'Ticket ' || t.number || ' : ' || case v_status
      when 'signale' then 'Signalé'
      when 'planifie' then 'Planifié'
      when 'en_cours' then 'En cours'
      when 'resolu' then 'Résolu'
      when 'clos' then 'Clôturé'
    end || ' (' || v_progress || ' %)',
    coalesce(v_note, ''),
    null,
    p_ticket
  );

  if v_status in ('resolu', 'clos') and not exists (
    select 1 from tickets x
     where x.room_id = t.room_id
       and x.id <> p_ticket
       and x.status in ('planifie', 'en_cours')
  ) then
    update rooms set status = 'disponible' where id = t.room_id;
  end if;

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    'ticket_mis_a_jour',
    'ticket',
    t.id,
    jsonb_strip_nulls(jsonb_build_object(
      'status', v_status::text,
      'progress', v_progress,
      'final_cost', t.final_cost,
      'note', v_note
    ))::text
  );

  return jsonb_build_object(
    'ticket_id', t.id,
    'ticket', t.number,
    'status', t.status,
    'progress', t.progress,
    'final_cost', t.final_cost
  );
end $$;

-- 2. Expose final_cost in read RPCs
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
  provider text,
  quote numeric,
  final_cost numeric,
  planned_start timestamptz,
  planned_end timestamptz,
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
    t.provider,
    t.quote,
    t.final_cost,
    t.planned_start,
    t.planned_end,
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
      or ats_matches_category(auth.uid(), t.category_id)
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
    'provider', t.provider,
    'quote', t.quote,
    'final_cost', t.final_cost,
    'planned_start', t.planned_start,
    'planned_end', t.planned_end,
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
      or ats_matches_category(auth.uid(), t.category_id)
    );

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
    'room_label', r.code || ', ' || b.name || ', ' || case when r.level = 0 then 'RDC' else 'Niveau ' || r.level end,
    'category_id', mc.id,
    'category_name_fr', mc.name_fr,
    'assigned_fixer_name', f.full_name,
    'provider', t.provider,
    'quote', t.quote,
    'final_cost', t.final_cost,
    'planned_start', t.planned_start,
    'planned_end', t.planned_end,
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

revoke execute on function update_ticket(bigint, int, text, ticket_status, numeric)
  from public, anon;
grant execute on function update_ticket(bigint, int, text, ticket_status, numeric)
  to authenticated;

grant execute on function
  list_ats_breakdowns(int, ticket_status, timestamptz, timestamptz, text, text),
  get_ats_breakdown_detail(bigint),
  get_my_breakdowns()
to authenticated;
