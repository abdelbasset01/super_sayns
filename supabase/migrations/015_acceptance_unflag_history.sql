-- =====================================================================
-- 015_acceptance_unflag_history.sql
-- Completes:
--   MA-03 / W2.4 : acceptance of the works by the reporter.
--   MA-04        : clear maintenance flags when the intervention ends and
--                  when an intervention is rescheduled away from a booking.
--   MA-05 (bonus): intervention history + cumulative costs on the room sheet.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Acceptance columns
-- ---------------------------------------------------------------------
alter table tickets add column if not exists accepted_at timestamptz;
alter table tickets add column if not exists accepted_by uuid
  references profiles(id) on delete set null;

create index if not exists tickets_accepted_by on tickets(accepted_by);

-- ---------------------------------------------------------------------
-- 2. Reporter accepts the completed works
-- ---------------------------------------------------------------------
create or replace function accept_intervention(p_ticket bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  select * into t from tickets where id = p_ticket for update;
  if not found then
    raise exception 'Ticket introuvable';
  end if;
  if t.reporter_id <> auth.uid() then
    raise exception 'Seul le déclarant peut réceptionner les travaux';
  end if;
  if t.status <> 'resolu' then
    raise exception 'La réception est possible uniquement après la résolution des travaux';
  end if;
  if t.accepted_at is not null then
    return jsonb_build_object(
      'ticket_id', t.id,
      'ticket', t.number,
      'accepted_at', t.accepted_at,
      'already_accepted', true
    );
  end if;

  update tickets
     set accepted_at = now(),
         accepted_by = auth.uid()
   where id = p_ticket
   returning * into t;

  insert into ticket_events(ticket_id, status, progress, note, actor)
  values (
    t.id,
    'resolu',
    100,
    'Travaux réceptionnés par le déclarant',
    auth.uid()
  );

  perform notify_managers(
    'Travaux réceptionnés : ' || t.number,
    'Le déclarant a réceptionné les travaux. Le ticket peut être clôturé.',
    null,
    t.id
  );

  return jsonb_build_object(
    'ticket_id', t.id,
    'ticket', t.number,
    'accepted_at', t.accepted_at,
    'already_accepted', false
  );
end $$;

revoke execute on function accept_intervention(bigint) from public, anon;
grant execute on function accept_intervention(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Read acceptance state (reporter or manager)
-- ---------------------------------------------------------------------
create or replace function get_ticket_acceptance(p_ticket bigint)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  t tickets;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  select * into t from tickets where id = p_ticket;
  if not found then
    return null;
  end if;
  if t.reporter_id <> auth.uid() and not is_manager() then
    raise exception 'Accès refusé';
  end if;

  return jsonb_build_object(
    'ticket_id', t.id,
    'accepted_at', t.accepted_at,
    'accepted_by', t.accepted_by,
    'accepted_by_name', (
      select full_name from profiles where id = t.accepted_by
    )
  );
end $$;

revoke execute on function get_ticket_acceptance(bigint) from public, anon;
grant execute on function get_ticket_acceptance(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 4. update_ticket: closure requires acceptance, and ending the
--    intervention clears the maintenance flags on the room's bookings.
--
-- The base schema defined update_ticket(...) as RETURNS void, while the
-- maintenance migrations return jsonb. PostgreSQL cannot change a return
-- type with CREATE OR REPLACE, so drop the old signature first.
-- ---------------------------------------------------------------------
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

  if v_status = 'clos' and t.accepted_at is null then
    raise exception 'La réception des travaux doit être confirmée par le déclarant avant la clôture';
  end if;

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
    -- The room is available again: clear the maintenance alerts raised by
    -- plan_intervention so impacted requesters no longer see a stale flag.
    update bookings
       set flagged = false,
           flag_reason = null
     where room_id = t.room_id
       and flagged = true
       and flag_reason like 'Salle en maintenance (%';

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
    'final_cost', t.final_cost,
    'accepted_at', t.accepted_at
  );
end $$;

revoke execute on function update_ticket(bigint, int, text, ticket_status, numeric)
  from public, anon;
grant execute on function update_ticket(bigint, int, text, ticket_status, numeric)
  to authenticated;

-- ---------------------------------------------------------------------
-- 5. plan_intervention: allow rescheduling and clear flags that no
--    longer overlap the new intervention window.
-- ---------------------------------------------------------------------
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
  v_alt_summary text;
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

  -- Rescheduling: remove flags on bookings that no longer overlap the new
  -- window. Overlapping bookings are flagged again below.
  update bookings bk
     set flagged = false,
         flag_reason = null
   where bk.room_id = t.room_id
     and bk.flagged = true
     and bk.flag_reason = 'Salle en maintenance (' || t.number || ')'
     and not (
       bk.status in ('en_attente', 'confirmee')
       and bk.start_at < p_end
       and bk.end_at > p_start
     );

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
    select k.*, r.code as room_code, p.full_name as requester_name
      from bookings k
      join rooms r on r.id = k.room_id
      left join profiles p on p.id = k.requester_id
     where k.room_id = t.room_id
       and k.status in ('en_attente', 'confirmee')
       and k.start_at < p_end and k.end_at > p_start
  loop
    alt := find_alternatives(b.room_id, b.start_at, b.end_at, b.headcount, b.equipment);

    update bookings
       set flagged = true,
           flag_reason = 'Salle en maintenance (' || t.number || ')'
     where id = b.id;

    select string_agg(
      (elem->>'code') || ' (' ||
      to_char((elem->>'start')::timestamptz at time zone 'Africa/Algiers', 'DD/MM HH24:MI') || ')',
      ', '
    )
    into v_alt_summary
    from jsonb_array_elements(alt) as elem;

    perform notify(
      b.requester_id,
      'Votre réservation est impactée par une maintenance',
      'Salle ' || b.room_code || ' en maintenance (' || t.number || '). '
        || case
             when v_alt_summary is not null then 'Alternatives proposées : ' || v_alt_summary
             else 'Consultez vos réservations pour choisir un autre créneau.'
           end,
      b.id,
      t.id
    );

    res := res || jsonb_build_object(
      'booking_id', b.id,
      'room_code', b.room_code,
      'requester_name', b.requester_name,
      'start_at', b.start_at,
      'end_at', b.end_at,
      'alternatives', alt
    );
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
      'planned_end', p_end,
      'impacted_count', jsonb_array_length(res)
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

-- ---------------------------------------------------------------------
-- 6. MA-05: intervention history + cumulative costs for a room sheet.
--    Costs are hidden from students and teachers, like elsewhere.
-- ---------------------------------------------------------------------
create or replace function get_room_maintenance_history(p_room_id int)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_hide_costs boolean := coalesce(my_role() in ('etudiant', 'enseignant'), false);
  v_tickets jsonb;
  v_total numeric;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'ticket_id', t.id,
    'ticket_number', t.number,
    'description', t.description,
    'category_name_fr', mc.name_fr,
    'status', case t.status
      when 'signale' then 'Signalé'
      when 'planifie' then 'Planifié'
      when 'en_cours' then 'En cours'
      when 'resolu' then 'Résolu'
      when 'clos' then 'Clôturé'
    end,
    'status_code', t.status,
    'progress', t.progress,
    'provider', case when v_hide_costs then null else t.provider end,
    'quote', case when v_hide_costs then null else t.quote end,
    'final_cost', case when v_hide_costs then null else t.final_cost end,
    'planned_start', t.planned_start,
    'planned_end', t.planned_end,
    'accepted_at', t.accepted_at,
    'created_at', to_char(t.created_at at time zone 'Africa/Algiers', 'DD/MM/YYYY'),
    'resolved_at', (
      select max(te.created_at)
        from ticket_events te
       where te.ticket_id = t.id
         and te.status in ('resolu', 'clos')
    )
  ) order by t.created_at desc), '[]'::jsonb)
  into v_tickets
  from tickets t
  left join maintenance_categories mc on mc.id = t.category_id
  where t.room_id = p_room_id;

  if not v_hide_costs then
    select coalesce(sum(t.final_cost), 0)
      into v_total
      from tickets t
     where t.room_id = p_room_id;
  end if;

  return jsonb_build_object(
    'room_id', p_room_id,
    'count', jsonb_array_length(v_tickets),
    'total_final_cost', v_total,
    'tickets', v_tickets
  );
end $$;

revoke execute on function get_room_maintenance_history(int) from public, anon;
grant execute on function get_room_maintenance_history(int) to authenticated;
