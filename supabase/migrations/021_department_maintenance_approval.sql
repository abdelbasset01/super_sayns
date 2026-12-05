create or replace function accept_intervention(p_ticket bigint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  t tickets;
  v_role app_role;
  v_entity_id int;
  v_room_entity_id int;
begin
  if auth.uid() is null then
    raise exception using
      errcode = '42501',
      message = 'Authentification requise';
  end if;

  select role, entity_id
    into v_role, v_entity_id
    from profiles
   where id = auth.uid();
  if v_role is null or v_role not in ('rectorat', 'chef_departement') then
    raise exception using
      errcode = '42501',
      message = 'Réservé au Rectorat et au Chef de département';
  end if;

  select * into t from tickets where id = p_ticket for update;
  if not found then
    raise exception 'Ticket introuvable';
  end if;
  if v_role = 'chef_departement' then
    select entity_id into v_room_entity_id from rooms where id = t.room_id;
    if v_room_entity_id is distinct from v_entity_id then
      raise exception using
        errcode = '42501',
        message = 'Ce ticket ne relève pas de votre département';
    end if;
  end if;
  if t.status is distinct from 'resolu'::ticket_status
    or t.progress is distinct from 100 then
    raise exception 'La réception est possible uniquement après résolution à 100 %%';
  end if;

  update tickets
     set status = 'clos',
         progress = 100,
         accepted_at = now(),
         accepted_by = auth.uid()
   where id = p_ticket
  returning * into t;

  insert into ticket_events(ticket_id, status, progress, note, actor)
  values (
    t.id,
    'clos',
    100,
    'Travaux réceptionnés par ' || case v_role
      when 'rectorat' then 'le Rectorat'
      else 'le Chef de département'
    end,
    auth.uid()
  );

  perform notify_managers(
    'Travaux réceptionnés : ' || t.number,
    'Les travaux ont été réceptionnés et le ticket est clôturé.',
    null,
    t.id
  );

  return jsonb_build_object(
    'ticket_id', t.id,
    'ticket', t.number,
    'status', t.status,
    'progress', t.progress,
    'accepted_at', t.accepted_at,
    'already_accepted', false
  );
end $$;

revoke execute on function accept_intervention(bigint) from public, anon;
grant execute on function accept_intervention(bigint) to authenticated;

create or replace function notify_ticket_resolution_approvers()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'resolu'
    and new.progress = 100
    and (
      old.status is distinct from new.status
      or old.progress is distinct from new.progress
    ) then
    insert into notifications(user_id, title, body, ticket_id)
    select
      p.id,
      'Validation requise : ' || new.number,
      'Un signalement est résolu et attend votre approbation.',
      new.id
    from profiles p
    where p.role = 'rectorat'
      or (
        p.role = 'chef_departement'
        and p.entity_id = (
          select r.entity_id from rooms r where r.id = new.room_id
        )
      );
  end if;
  return new;
end $$;

drop trigger if exists tickets_notify_resolution_approvers on tickets;
create trigger tickets_notify_resolution_approvers
  after update of status, progress on tickets
  for each row
  when (new.status = 'resolu' and new.progress = 100)
  execute function notify_ticket_resolution_approvers();
