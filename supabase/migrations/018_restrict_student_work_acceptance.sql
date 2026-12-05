-- Restrict work reception to non-student roles.
create or replace function accept_intervention(p_ticket bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;
  if my_role() = 'etudiant' then
    raise exception using
      errcode = '42501',
      message = 'Étudiant non autorisé à réceptionner les travaux';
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
