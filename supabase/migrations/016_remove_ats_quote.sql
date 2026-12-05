-- =====================================================================
-- 016_remove_ats_quote.sql
-- Removes the "Devis (DA)" capability from the ATS intervention flow.
--
-- The quote is no longer accepted by plan_intervention(), no longer sent
-- by the ATS UI, and is cleared whenever an intervention is scheduled or
-- rescheduled. Historical costs remain in tickets.final_cost (that is the
-- real cost, not the quote) and the column tickets.quote is kept for
-- database compatibility with older read functions.
-- =====================================================================

-- The previous signature accepted p_quote. PostgreSQL cannot remove an
-- argument with CREATE OR REPLACE, so the old function is dropped first.
drop function if exists plan_intervention(
  bigint, timestamptz, timestamptz, text, numeric
);

create or replace function plan_intervention(
  p_ticket bigint,
  p_start timestamptz,
  p_end timestamptz,
  p_provider text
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
         quote = null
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
    'Intervention planifiée le ' || v_when || ' (' || v_provider || ')',
    auth.uid()
  );

  perform notify(
    t.reporter_id,
    'Intervention planifiée : ' || t.number,
    'Date : ' || v_when || ' · Prestataire : ' || v_provider,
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
    'planned_start', t.planned_start,
    'planned_end', t.planned_end,
    'impacted', res
  );
end $$;

revoke execute on function plan_intervention(
  bigint, timestamptz, timestamptz, text
) from public, anon;
grant execute on function plan_intervention(
  bigint, timestamptz, timestamptz, text
) to authenticated;
