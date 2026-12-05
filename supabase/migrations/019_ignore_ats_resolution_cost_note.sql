-- ATS resolution updates ignore any submitted cost or note values.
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
  v_note text;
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

  -- ATS resolution may not supply a custom note or cost.
  v_note := null;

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
         status = v_status
   where id = p_ticket
  returning * into t;

  insert into ticket_events(ticket_id, status, progress, note, actor)
  values (
    p_ticket,
    v_status,
    v_progress,
    case v_status
      when 'resolu' then 'Intervention terminée (100 %)'
      when 'clos' then 'Ticket clôturé (100 %)'
      when 'en_cours' then 'Intervention en cours (' || v_progress || ' %)'
      else 'Mise à jour (' || v_progress || ' %)'
    end,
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
    '',
    null,
    p_ticket
  );

  if v_status in ('resolu', 'clos') and not exists (
    select 1 from tickets x
     where x.room_id = t.room_id
       and x.id <> p_ticket
       and x.status in ('planifie', 'en_cours')
  ) then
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
