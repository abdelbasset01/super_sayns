-- =====================================================================
-- 004_restrict_ats_report_breakdown.sql
-- Server-side enforcement: ATS users cannot report new breakdowns
-- (allowed for etudiant, enseignant, chef_departement, rectorat).
-- =====================================================================

create or replace function report_breakdown(
  p_room int,
  p_description text,
  p_urgency urgency_level default 'normale',
  p_photos text[] default '{}',
  p_category_id int default null,
  p_idem text default null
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
    room_id, reporter_id, description, urgency, photo_paths, category_id, idempotency_key
  )
  values (
    p_room, auth.uid(), p_description, p_urgency, coalesce(p_photos, '{}'), p_category_id, p_idem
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
    'idempotent_replay', false,
    'assignment', v_assign
  );
end $$;
