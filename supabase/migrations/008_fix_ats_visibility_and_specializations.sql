-- =====================================================================
-- 008_fix_ats_visibility_and_specializations.sql
-- Fixes missing ATS notifications & missing tickets on /maintenance when
-- a student reports a category outside the first 4 categories, or when
-- an ATS account has no rows in ats_specializations.
--
-- Rules:
--   - Existing ATS accounts are granted all 8 standard categories.
--   - If an ATS user has explicit rows in ats_specializations, they remain
--     scoped to those categories (preserving category-scoped tests/users).
--   - If an ATS user has zero rows in ats_specializations, they act as a
--     generalist ATS and see/receive notifications for all categories.
-- =====================================================================

-- 1. Grant all 8 standard categories to existing ATS profiles
insert into ats_specializations (user_id, category_id)
select p.id, mc.id
from profiles p
cross join maintenance_categories mc
where p.role = 'ats'
  and mc.code in (
    'electrical',
    'locks_access',
    'building_plumbing',
    'hvac',
    'lab_sports',
    'audiovisual',
    'it_network',
    'carpentry_glazing'
  )
on conflict do nothing;

-- 2. Helper: true if the ATS user is allowed to handle p_category_id
--    (explicitly specialized, OR generalist ATS with 0 specialization rows)
create or replace function ats_matches_category(p_user_id uuid, p_category_id int)
returns boolean
language sql stable security definer set search_path = public as $$
  select (
    p_category_id is null
    or exists (
      select 1 from ats_specializations s
      where s.user_id = p_user_id and s.category_id = p_category_id
    )
    or not exists (
      select 1 from ats_specializations s
      where s.user_id = p_user_id
    )
  )
$$;

-- 3. report_breakdown: notify matching/generalist ATS + department head
create or replace function report_breakdown(
  p_room int,
  p_description text,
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
    p.role = 'ats' and ats_matches_category(p.id, p_category_id)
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

-- 4. Update ATS queue, detail, scheduling, and photo access checks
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

create or replace function plan_intervention(
  p_ticket bigint,
  p_start timestamptz,
  p_end timestamptz,
  p_provider text,
  p_quote numeric default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
  b record;
  res jsonb := '[]'::jsonb;
  alt jsonb;
  v_provider text := nullif(btrim(coalesce(p_provider, '')), '');
  v_when text;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if my_role() <> 'ats' then
    raise exception 'Réservé au personnel ATS';
  end if;
  if p_start is null or p_end is null or p_end <= p_start then
    raise exception 'Créneau d''intervention invalide (la fin doit être après le début)';
  end if;
  if v_provider is null then
    raise exception 'Veuillez indiquer un prestataire (interne ou externe)';
  end if;
  if p_quote is not null and p_quote < 0 then
    raise exception 'Le devis ne peut pas être négatif';
  end if;

  select * into t from tickets where id = p_ticket for update;
  if not found then
    raise exception 'Ticket introuvable';
  end if;
  if t.status in ('resolu', 'clos') then
    raise exception 'Impossible de planifier un ticket déjà clôturé';
  end if;
  if not ats_matches_category(auth.uid(), t.category_id) then
    raise exception 'Accès refusé : catégorie hors de vos spécialités';
  end if;

  update tickets
     set status = 'planifie',
         planned_start = p_start,
         planned_end = p_end,
         provider = v_provider,
         quote = p_quote
   where id = p_ticket
   returning * into t;

  update rooms set status = 'maintenance' where id = t.room_id;

  v_when := to_char(p_start at time zone 'Africa/Algiers', 'DD/MM/YYYY HH24:MI')
    || ' → ' || to_char(p_end at time zone 'Africa/Algiers', 'HH24:MI');

  insert into ticket_events(ticket_id, status, progress, note, actor)
  values (
    t.id,
    'planifie',
    t.progress,
    'Intervention planifiée le ' || v_when || ' (' || v_provider
      || case when p_quote is not null then ', devis : ' || p_quote::text || ' DA' else '' end || ')',
    auth.uid()
  );

  perform notify(
    t.reporter_id,
    'Intervention planifiée : ' || t.number,
    'Date : ' || v_when || ' · Prestataire : ' || v_provider
      || case when p_quote is not null then ' · Devis : ' || p_quote::text || ' DA' else '' end,
    null,
    t.id
  );

  for b in
    select * from bookings k
     where k.room_id = t.room_id
       and k.status in ('en_attente', 'confirmee')
       and k.start_at < p_end and k.end_at > p_start
  loop
    alt := find_alternatives(b.room_id, b.start_at, b.end_at, b.headcount, b.equipment);
    update bookings
       set flagged = true,
           flag_reason = 'Salle en maintenance (' || t.number || ')'
     where id = b.id;
    perform notify(
      b.requester_id,
      'Votre réservation est impactée par une maintenance',
      'Des alternatives vous sont proposées dans l''application',
      b.id,
      t.id
    );
    res := res || jsonb_build_object('booking_id', b.id, 'alternatives', alt);
  end loop;

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    'intervention_planifiee',
    'ticket',
    t.id,
    jsonb_build_object(
      'provider', v_provider,
      'quote', p_quote,
      'planned_start', p_start,
      'planned_end', p_end
    )::text
  );

  return jsonb_build_object(
    'ticket_id', t.id,
    'ticket', t.number,
    'status', t.status,
    'provider', t.provider,
    'quote', t.quote,
    'planned_start', t.planned_start,
    'planned_end', t.planned_end,
    'impacted', res
  );
end $$;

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
          and ats_matches_category(auth.uid(), t.category_id)
        )
      )
  )
$$;

drop policy if exists read_tickets on tickets;
create policy read_tickets on tickets
  for select to authenticated using (
    reporter_id = auth.uid()
    or my_role() in ('chef_departement', 'rectorat')
    or (
      my_role() = 'ats'
      and ats_matches_category(auth.uid(), category_id)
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
            and ats_matches_category(auth.uid(), t.category_id)
          )
        )
    )
  );

grant execute on function ats_matches_category(uuid, int) to authenticated;
grant execute on function report_breakdown(int, text, urgency_level, text[], int, text, boolean) to authenticated;
grant execute on function list_ats_breakdowns(int, ticket_status, timestamptz, timestamptz, text, text) to authenticated;
grant execute on function get_ats_breakdown_detail(bigint) to authenticated;
grant execute on function plan_intervention(bigint, timestamptz, timestamptz, text, numeric) to authenticated;
