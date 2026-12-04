-- =====================================================================
-- Migration 008 : Workflow Doyen de la faculté (faculte)
-- - Compte démo doyen@demo.dz dans ensure_profile & reset_demo
-- - RPC assign_rooms_entity (faculte / rectorat) avec audit_log & notifications
-- - Droits de validation (usage commun -> ats/faculte, dept -> chef_departement)
-- - Routage des arbitrages (inter-département -> faculte, même dept -> chef, commun -> ats/faculte)
-- - Dashboard Doyen (taux d'occupation hebdomadaire, arbitrages inter-dept, maintenance)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Helpers : is_manager inclut 'faculte'
-- ---------------------------------------------------------------------
create or replace function public.is_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(my_role() in ('ats', 'chef_departement', 'faculte', 'rectorat'), false)
$$;

-- Autoriser aussi 'faculte' à consulter audit_log
do $$ begin
  if not exists (
    select 1 from pg_policies where schemaname = 'public' and tablename = 'audit_log' and policyname = 'faculte_read_audit'
  ) then
    create policy faculte_read_audit on public.audit_log
      for select to authenticated
      using (my_role() = 'faculte');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. Profil automatique pour doyen@demo.dz
-- ---------------------------------------------------------------------
create or replace function public.ensure_profile(
  p_id uuid,
  p_email text,
  p_meta jsonb default '{}'
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text := split_part(coalesce(p_email, ''), '@', 1);
  v_role app_role;
  v_entity int;
begin
  v_role := case
    when v_prefix in ('doyen', 'faculte') then 'faculte'::app_role
    when v_prefix in ('etudiant', 'enseignant', 'ats', 'chef_departement', 'rectorat')
      then v_prefix::app_role
    else 'etudiant'::app_role
  end;

  select id into v_entity from entities
   where name = case
     when v_role = 'faculte' then 'Faculté des Sciences Exactes et Informatique'
     when v_role in ('ats', 'rectorat') then 'Administration'
     else 'Département d''Informatique'
   end
   order by id limit 1;

  insert into profiles (id, full_name, role, entity_id)
  values (
    p_id,
    coalesce(nullif(p_meta->>'full_name', ''), case v_role
      when 'etudiant' then 'Étudiant Démo'
      when 'enseignant' then 'Enseignant Démo'
      when 'ats' then 'Agent ATS Démo'
      when 'chef_departement' then 'Chef de Département Démo'
      when 'faculte' then 'Doyen de la faculté Démo'
      else 'Rectorat Démo' end),
    v_role,
    v_entity
  )
  on conflict (id) do nothing;
end $$;

-- Rattacher et corriger les comptes doyen@* déjà existants le cas échéant
select public.ensure_profile(id, email, coalesce(raw_user_meta_data, '{}'::jsonb))
  from auth.users
 where split_part(coalesce(email, ''), '@', 1) in ('doyen', 'faculte');

update public.profiles p
   set role = 'faculte'::app_role,
       full_name = case
         when p.full_name = 'Étudiant Démo' or coalesce(p.full_name, '') = '' then 'Doyen de la faculté Démo'
         else p.full_name
       end,
       entity_id = (
         select id from public.entities
          where name = 'Faculté des Sciences Exactes et Informatique'
          order by id limit 1
       )
  from auth.users u
 where u.id = p.id
   and split_part(coalesce(u.email, ''), '@', 1) in ('doyen', 'faculte');

-- ---------------------------------------------------------------------
-- 3. Répartition des salles : assign_rooms_entity (faculte / rectorat)
-- ---------------------------------------------------------------------
create or replace function public.assign_rooms_entity(
  p_room_ids int[],
  p_entity_id int,
  p_reason text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role app_role := my_role();
  v_target entities;
  v_room record;
  v_updated_count int := 0;
  v_affected_depts int[] := '{}';
  v_dept_id int;
  v_added_codes text;
  v_removed_codes text;
  v_msg text;
begin
  if v_role not in ('faculte', 'rectorat') then
    raise exception 'Droits insuffisants : réservé au Doyen de la faculté et au Rectorat';
  end if;

  if p_room_ids is null or array_length(p_room_ids, 1) is null then
    raise exception 'Aucune salle sélectionnée';
  end if;

  select * into v_target from entities where id = p_entity_id;
  if not found then
    raise exception 'Entité cible introuvable';
  end if;

  for v_room in
    select r.id, r.code, r.entity_id as old_entity_id
      from rooms r
     where r.id = any(p_room_ids)
       and r.entity_id is distinct from p_entity_id
     for update
  loop
    update rooms
       set entity_id = p_entity_id
     where id = v_room.id;

    insert into audit_log(actor, action, entity, entity_id, reason)
    values (
      auth.uid(),
      'affectation_salle',
      'room',
      v_room.id,
      coalesce(nullif(trim(coalesce(p_reason, '')), ''), concat('Affectation vers ', v_target.name))
    );

    if v_room.old_entity_id is not null and not (v_room.old_entity_id = any(v_affected_depts)) then
      v_affected_depts := array_append(v_affected_depts, v_room.old_entity_id);
    end if;

    v_updated_count := v_updated_count + 1;
  end loop;

  if v_updated_count > 0 and not (p_entity_id = any(v_affected_depts)) then
    v_affected_depts := array_append(v_affected_depts, p_entity_id);
  end if;

  -- Notifier le chef de chaque département affecté
  foreach v_dept_id in array v_affected_depts
  loop
    if exists (select 1 from entities e where e.id = v_dept_id and e.kind = 'departement') then
      if v_dept_id = p_entity_id then
        select string_agg(code, ', ' order by code) into v_added_codes
          from rooms
         where id = any(p_room_ids) and entity_id = v_dept_id;
        v_msg := concat('Salle(s) affectée(s) à votre département : ', coalesce(v_added_codes, '—'));
      else
        select string_agg(code, ', ' order by code) into v_removed_codes
          from rooms
         where id = any(p_room_ids) and entity_id = p_entity_id;
        v_msg := concat('Salle(s) réaffectée(s) vers ', v_target.name, ' : ', coalesce(v_removed_codes, '—'));
      end if;

      insert into notifications(user_id, title, body)
      select p.id, 'Mise à jour de la répartition des salles', v_msg
        from profiles p
       where p.role = 'chef_departement'
         and p.entity_id = v_dept_id;
    end if;
  end loop;

  return jsonb_build_object(
    'updated_count', v_updated_count,
    'target_entity_id', p_entity_id,
    'target_entity_name', v_target.name
  );
end $$;

grant execute on function public.assign_rooms_entity(int[], int, text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Demandes à valider : scoping strict
--    - chef_departement : uniquement les salles de son département
--    - ats / faculte : salles "usage commun" (kind = 'faculte') + administration
--    - rectorat : toutes les salles
-- ---------------------------------------------------------------------
drop function if exists public.list_pending_requests();

create or replace function public.list_pending_requests()
returns table (
  booking_id bigint,
  status booking_status,
  usage usage_type,
  priority_rank int,
  requester_id uuid,
  requester_name text,
  requester_role app_role,
  room_id int,
  room_code text,
  building_name text,
  start_at timestamptz,
  end_at timestamptz,
  purpose text,
  headcount int,
  equipment text[],
  created_at timestamptz,
  displaced_booking_id bigint,
  displaced_owner_name text,
  displaced_usage usage_type,
  displaced_start_at timestamptz,
  displaced_end_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with caller as (
    select id, role, entity_id
      from profiles
     where id = auth.uid()
  )
  select
    b.id as booking_id,
    b.status,
    b.usage,
    pr.rank as priority_rank,
    b.requester_id,
    req.full_name as requester_name,
    req.role as requester_role,
    b.room_id,
    r.code as room_code,
    bld.name as building_name,
    b.start_at,
    b.end_at,
    b.purpose,
    b.headcount,
    b.equipment,
    b.created_at,
    disp.id as displaced_booking_id,
    disp_req.full_name as displaced_owner_name,
    disp.usage as displaced_usage,
    disp.start_at as displaced_start_at,
    disp.end_at as displaced_end_at
  from bookings b
  join priority_rules pr on pr.usage = b.usage
  join profiles req on req.id = b.requester_id
  join rooms r on r.id = b.room_id
  join buildings bld on bld.id = r.building_id
  left join entities room_ent on room_ent.id = r.entity_id
  cross join caller c
  left join bookings disp on disp.id = b.displaces_id
  left join profiles disp_req on disp_req.id = disp.requester_id
  where b.status = 'en_attente'
    and (
      c.role = 'rectorat'
      or (c.role = 'chef_departement' and r.entity_id = c.entity_id)
      or (c.role in ('ats', 'faculte') and room_ent.kind in ('faculte', 'administration'))
    )
  order by pr.rank asc, b.created_at asc;
$$;

grant execute on function public.list_pending_requests() to authenticated;

create or replace function public.validate_booking(
  p_id bigint,
  p_approve boolean,
  p_reason text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b bookings;
  v_role app_role;
  v_entity_id int;
  v_room_entity_id int;
  v_room_entity_kind text;
begin
  if not is_manager() then
    raise exception 'Droits insuffisants';
  end if;

  if not p_approve and coalesce(trim(p_reason), '') = '' then
    raise exception 'Un motif de refus est obligatoire';
  end if;

  select role, entity_id into v_role, v_entity_id
    from profiles
   where id = auth.uid();

  select *
    into b
    from bookings
   where id = p_id
     and status = 'en_attente'
   for update;

  if not found then
    raise exception 'Demande introuvable ou déjà traitée';
  end if;

  select r.entity_id, e.kind
    into v_room_entity_id, v_room_entity_kind
    from rooms r
    left join entities e on e.id = r.entity_id
   where r.id = b.room_id;

  if v_role = 'chef_departement' and v_room_entity_id is distinct from v_entity_id then
    raise exception 'Accès refusé : salle hors de votre département';
  elsif v_role in ('ats', 'faculte') and coalesce(v_room_entity_kind, '') not in ('faculte', 'administration') then
    raise exception 'Accès refusé : cette salle est gérée par son département';
  end if;

  update bookings
     set status = case when p_approve then 'confirmee' else 'refusee' end,
         decision_reason = nullif(trim(coalesce(p_reason, '')), '')
   where id = p_id;

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    case when p_approve then 'validation_acceptee' else 'validation_refusee' end,
    'booking',
    p_id,
    nullif(trim(coalesce(p_reason, '')), '')
  );
end $$;

grant execute on function public.validate_booking(bigint, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Routage des arbitrages (spec W1 étape 3)
--    - Salle usage commun (faculte/admin) -> ats ou faculte
--    - Départements différents (req.entity_id <> disp_req.entity_id) -> faculte (Doyen)
--    - Même département -> chef_departement de la salle
-- ---------------------------------------------------------------------
drop function if exists public.list_arbitrages();

create or replace function public.list_arbitrages()
returns table (
  booking_id bigint,
  status booking_status,
  usage usage_type,
  priority_rank int,
  requester_id uuid,
  requester_name text,
  requester_role app_role,
  requester_entity_id int,
  requester_entity_name text,
  room_id int,
  room_code text,
  building_name text,
  room_entity_id int,
  room_entity_name text,
  room_entity_kind text,
  is_inter_department boolean,
  start_at timestamptz,
  end_at timestamptz,
  purpose text,
  headcount int,
  equipment text[],
  created_at timestamptz,
  displaced_booking_id bigint,
  displaced_owner_name text,
  displaced_owner_role app_role,
  displaced_entity_id int,
  displaced_entity_name text,
  displaced_usage usage_type,
  displaced_priority_rank int,
  displaced_purpose text,
  displaced_headcount int,
  displaced_status booking_status,
  displaced_start_at timestamptz,
  displaced_end_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with caller as (
    select id, role, entity_id
      from profiles
     where id = auth.uid()
  )
  select
    b.id as booking_id,
    b.status,
    b.usage,
    pr.rank as priority_rank,
    b.requester_id,
    req.full_name as requester_name,
    req.role as requester_role,
    req.entity_id as requester_entity_id,
    req_ent.name as requester_entity_name,
    b.room_id,
    r.code as room_code,
    bld.name as building_name,
    r.entity_id as room_entity_id,
    room_ent.name as room_entity_name,
    room_ent.kind as room_entity_kind,
    (disp.id is not null and req.entity_id is distinct from disp_req.entity_id) as is_inter_department,
    b.start_at,
    b.end_at,
    b.purpose,
    b.headcount,
    b.equipment,
    b.created_at,
    disp.id as displaced_booking_id,
    disp_req.full_name as displaced_owner_name,
    disp_req.role as displaced_owner_role,
    disp_req.entity_id as displaced_entity_id,
    disp_ent.name as displaced_entity_name,
    disp.usage as displaced_usage,
    disp_pr.rank as displaced_priority_rank,
    disp.purpose as displaced_purpose,
    disp.headcount as displaced_headcount,
    disp.status as displaced_status,
    disp.start_at as displaced_start_at,
    disp.end_at as displaced_end_at
  from bookings b
  join priority_rules pr on pr.usage = b.usage
  join profiles req on req.id = b.requester_id
  left join entities req_ent on req_ent.id = req.entity_id
  join rooms r on r.id = b.room_id
  join buildings bld on bld.id = r.building_id
  left join entities room_ent on room_ent.id = r.entity_id
  cross join caller c
  left join bookings disp on disp.id = b.displaces_id
  left join profiles disp_req on disp_req.id = disp.requester_id
  left join entities disp_ent on disp_ent.id = disp_req.entity_id
  left join priority_rules disp_pr on disp_pr.usage = disp.usage
  where b.status = 'arbitrage'
    and (
      c.role = 'rectorat'
      or (
        room_ent.kind in ('faculte', 'administration')
        and c.role in ('ats', 'faculte')
      )
      or (
        coalesce(room_ent.kind, 'departement') = 'departement'
        and disp.id is not null
        and req.entity_id is distinct from disp_req.entity_id
        and c.role = 'faculte'
      )
      or (
        coalesce(room_ent.kind, 'departement') = 'departement'
        and (disp.id is null or req.entity_id is not distinct from disp_req.entity_id)
        and c.role = 'chef_departement'
        and r.entity_id = c.entity_id
      )
    )
  order by pr.rank asc, b.created_at asc;
$$;

grant execute on function public.list_arbitrages() to authenticated;

create or replace function public.resolve_arbitration(
  p_id bigint,
  p_approve boolean,
  p_reason text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b bookings;
  v_role app_role;
  v_entity_id int;
  v_room_entity_id int;
  v_room_entity_kind text;
  v_req_entity_id int;
  v_disp_entity_id int;
  v_is_inter_dept boolean;
begin
  if not is_manager() then
    raise exception 'Droits insuffisants';
  end if;

  if not p_approve and coalesce(trim(p_reason), '') = '' then
    raise exception 'Un motif de refus est obligatoire';
  end if;

  select role, entity_id into v_role, v_entity_id
    from profiles
   where id = auth.uid();

  select b1.*
    into b
    from bookings b1
   where b1.id = p_id
     and b1.status = 'arbitrage'
   for update;

  if not found then
    raise exception 'Pas d''arbitrage en cours';
  end if;

  select r.entity_id, e.kind
    into v_room_entity_id, v_room_entity_kind
    from rooms r
    left join entities e on e.id = r.entity_id
   where r.id = b.room_id;

  select entity_id into v_req_entity_id from profiles where id = b.requester_id;

  if b.displaces_id is not null then
    select p.entity_id into v_disp_entity_id
      from bookings d
      join profiles p on p.id = d.requester_id
     where d.id = b.displaces_id;
  end if;

  v_is_inter_dept := (b.displaces_id is not null and v_req_entity_id is distinct from v_disp_entity_id);

  -- Contrôle de routage serveur
  if v_role = 'rectorat' then
    null; -- autorisé
  elsif coalesce(v_room_entity_kind, '') in ('faculte', 'administration') then
    if v_role not in ('ats', 'faculte') then
      raise exception 'Accès refusé : arbitrage sur salle commune réservé à l''ATS ou au Doyen';
    end if;
  elsif v_is_inter_dept then
    if v_role <> 'faculte' then
      raise exception 'Accès refusé : arbitrage inter-départements réservé au Doyen de la faculté';
    end if;
  else
    if v_role <> 'chef_departement' or v_room_entity_id is distinct from v_entity_id then
      raise exception 'Accès refusé : arbitrage réservé au chef du département propriétaire';
    end if;
  end if;

  if p_approve then
    update bookings k
       set status = 'deplacee',
           decision_reason = coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Déplacée : réservation prioritaire')
     where k.room_id = b.room_id
       and k.id <> b.id
       and k.status in ('en_attente', 'confirmee')
       and k.start_at < b.end_at
       and k.end_at > b.start_at;

    update bookings
       set status = 'confirmee',
           decision_reason = nullif(trim(coalesce(p_reason, '')), '')
     where id = p_id;
  else
    update bookings
       set status = 'refusee',
           decision_reason = nullif(trim(coalesce(p_reason, '')), '')
     where id = p_id;
  end if;

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    case when p_approve then 'arbitrage_accepte' else 'arbitrage_refuse' end,
    'booking',
    p_id,
    nullif(trim(coalesce(p_reason, '')), '')
  );
end $$;

grant execute on function public.resolve_arbitration(bigint, boolean, text) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Dashboard Doyen : occupation hebdo, arbitrages inter-départements,
--    salles en maintenance
-- ---------------------------------------------------------------------
create or replace function public.get_doyen_dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_role app_role := my_role();
  v_today date := (now() at time zone 'Africa/Algiers')::date;
  v_week_start date;
  v_week_start_ts timestamptz;
  v_week_end_ts timestamptz;
  v_occupancy jsonb;
  v_arbitrages jsonb;
  v_maintenance jsonb;
begin
  if v_role not in ('faculte', 'rectorat') then
    raise exception 'Droits insuffisants';
  end if;

  -- Dimanche de la semaine courante (0 = dimanche en PostgreSQL dow)
  v_week_start := v_today - extract(dow from v_today)::int;
  v_week_start_ts := (v_week_start + time '00:00') at time zone 'Africa/Algiers';
  v_week_end_ts   := ((v_week_start + 5) + time '00:00') at time zone 'Africa/Algiers';

  select coalesce(jsonb_agg(row_to_json(t) order by t.entity_kind, t.entity_name), '[]'::jsonb)
    into v_occupancy
    from (
      select
        e.id as entity_id,
        e.name as entity_name,
        e.kind as entity_kind,
        count(distinct r.id)::int as room_count,
        round(
          coalesce(
            sum(
              extract(epoch from (
                least(b.end_at, v_week_end_ts) - greatest(b.start_at, v_week_start_ts)
              )) / 3600.0
            ) filter (
              where b.status = 'confirmee'
                and b.start_at < v_week_end_ts
                and b.end_at > v_week_start_ts
            ),
            0
          )::numeric,
          1
        ) as booked_hours,
        (count(distinct r.id) * 60)::int as capacity_hours,
        case
          when count(distinct r.id) = 0 then 0
          else round(
            (
              coalesce(
                sum(
                  extract(epoch from (
                    least(b.end_at, v_week_end_ts) - greatest(b.start_at, v_week_start_ts)
                  )) / 3600.0
                ) filter (
                  where b.status = 'confirmee'
                    and b.start_at < v_week_end_ts
                    and b.end_at > v_week_start_ts
                ),
                0
              ) / (count(distinct r.id) * 60.0) * 100.0
            )::numeric,
            1
          )
        end as occupancy_pct
      from entities e
      left join rooms r on r.entity_id = e.id
      left join bookings b on b.room_id = r.id
      where e.kind in ('departement', 'faculte')
      group by e.id, e.name, e.kind
    ) t;

  select coalesce(jsonb_agg(row_to_json(a) order by a.priority_rank, a.created_at), '[]'::jsonb)
    into v_arbitrages
    from (
      select
        booking_id,
        room_code,
        building_name,
        usage,
        priority_rank,
        requester_name,
        requester_entity_name,
        displaced_owner_name,
        displaced_entity_name,
        displaced_usage,
        start_at,
        end_at,
        created_at
      from list_arbitrages()
      where is_inter_department = true or room_entity_kind = 'faculte'
    ) a;

  select coalesce(jsonb_agg(row_to_json(m) order by m.code), '[]'::jsonb)
    into v_maintenance
    from (
      select
        r.id,
        r.code,
        bld.name as building_name,
        r.level,
        r.type,
        coalesce(e.name, 'Non affectée') as entity_name
      from rooms r
      join buildings bld on bld.id = r.building_id
      left join entities e on e.id = r.entity_id
      where r.status = 'maintenance'
      order by r.code
    ) m;

  return jsonb_build_object(
    'week_start', v_week_start,
    'occupancy', v_occupancy,
    'arbitrages', v_arbitrages,
    'maintenance_rooms', v_maintenance
  );
end $$;

grant execute on function public.get_doyen_dashboard() to authenticated;
