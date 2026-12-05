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
  order by t.created_at desc, t.id desc;
end $$;
