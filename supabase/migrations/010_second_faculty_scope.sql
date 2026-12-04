-- =====================================================================
-- Migration 010 : Multi-faculté (Faculté de Médecine) + Isolation Doyen
-- Règle : Un doyen (faculte) ne voit et ne gère que les bâtiments où
--   buildings.faculty_id = profiles.entity_id et les départements où
--   entities.parent_id = profiles.entity_id. Le rectorat voit tout.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Colonnes de hiérarchie : entities.parent_id & buildings.faculty_id
-- ---------------------------------------------------------------------
alter table public.entities
  add column if not exists parent_id int references public.entities(id);

alter table public.buildings
  add column if not exists faculty_id int references public.entities(id);

-- Rattacher les départements et bâtiments existants à la Faculté des Sciences
do $$
declare
  v_sci_id int;
begin
  select id into v_sci_id
    from public.entities
   where name = 'Faculté des Sciences Exactes et Informatique'
     and kind = 'faculte'
   order by id limit 1;

  if v_sci_id is not null then
    update public.entities
       set parent_id = v_sci_id
     where kind = 'departement'
       and parent_id is null
       and name in (
         'Département d''Informatique',
         'Département de Mathématiques',
         'Département de Physique'
       );

    update public.buildings
       set faculty_id = coalesce(entity_id, v_sci_id)
     where faculty_id is null;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. Données : Faculté de Médecine, 2 départements, 2 bâtiments, 10 salles
-- ---------------------------------------------------------------------
insert into public.entities (name, kind, parent_id)
select 'Faculté de Médecine', 'faculte', null
where not exists (
  select 1 from public.entities where name = 'Faculté de Médecine'
);

do $$
declare
  v_med_id int;
  v_med_gen_id int;
  v_pharm_id int;
  v_b1_id int;
  v_b2_id int;
begin
  select id into v_med_id
    from public.entities
   where name = 'Faculté de Médecine'
   order by id limit 1;

  insert into public.entities (name, kind, parent_id)
  select v.name, 'departement', v_med_id
  from (values ('Médecine générale'), ('Pharmacie')) as v(name)
  where not exists (select 1 from public.entities e where e.name = v.name);

  select id into v_med_gen_id from public.entities where name = 'Médecine générale' order by id limit 1;
  select id into v_pharm_id   from public.entities where name = 'Pharmacie'         order by id limit 1;

  insert into public.buildings (name, entity_id, faculty_id)
  select v.name, v_med_id, v_med_id
  from (values ('Bloc Médecine 1'), ('Bloc Médecine 2')) as v(name)
  where not exists (select 1 from public.buildings b where b.name = v.name);

  select id into v_b1_id from public.buildings where name = 'Bloc Médecine 1' order by id limit 1;
  select id into v_b2_id from public.buildings where name = 'Bloc Médecine 2' order by id limit 1;

  -- 10 salles de types mixtes dont 2 amphithéâtres
  insert into public.rooms (code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status)
  select
    x.code,
    x.bld_id,
    x.lvl,
    x.rtype::public.room_type,
    x.cap_nom,
    x.cap_max,
    x.equip,
    x.ent_id,
    'disponible'::public.room_status
  from (values
    ('MED-A1',    v_b1_id, 0, 'amphi',         180, 200, array['projecteur','climatisation','acces_pmr','reseau'], v_med_id),
    ('MED-101',   v_b1_id, 1, 'salle_td_tp',    35,  40, array['projecteur','climatisation'],                      v_med_gen_id),
    ('MED-102',   v_b1_id, 1, 'salle_td_tp',    35,  40, array['projecteur','tbi'],                                v_med_gen_id),
    ('MED-L01',   v_b1_id, 0, 'labo',           24,  28, array['climatisation','reseau'],                           v_med_gen_id),
    ('MED-R01',   v_b1_id, 0, 'salle_reunion',  16,  20, array['projecteur','climatisation','reseau'],             v_med_id),
    ('MED-A2',    v_b2_id, 0, 'amphi',         150, 170, array['projecteur','climatisation','reseau'],             v_med_id),
    ('PHARM-101', v_b2_id, 1, 'salle_td_tp',    30,  35, array['projecteur'],                                      v_pharm_id),
    ('PHARM-102', v_b2_id, 1, 'salle_td_tp',    30,  35, array['projecteur','climatisation'],                      v_pharm_id),
    ('PHARM-L01', v_b2_id, 0, 'labo',           20,  24, array['climatisation','reseau'],                           v_pharm_id),
    ('MED-V01',   v_b2_id, 1, 'visio',          20,  24, array['projecteur','climatisation','reseau'],             v_med_id)
  ) as x(code, bld_id, lvl, rtype, cap_nom, cap_max, equip, ent_id)
  where not exists (select 1 from public.rooms r where r.code = x.code);
end $$;

-- ---------------------------------------------------------------------
-- 3. Comptes démo : doyen.medecine@demo.dz & chef.medecine@demo.dz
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
  v_prefix text := lower(split_part(coalesce(p_email, ''), '@', 1));
  v_role app_role;
  v_entity int;
begin
  v_role := case
    when v_prefix in ('doyen', 'faculte', 'doyen.medecine') then 'faculte'::app_role
    when v_prefix in ('chef_departement', 'chef.medecine') then 'chef_departement'::app_role
    when v_prefix in ('etudiant', 'enseignant', 'ats', 'rectorat')
      then v_prefix::app_role
    else 'etudiant'::app_role
  end;

  select id into v_entity from entities
   where name = case
     when v_prefix = 'doyen.medecine' then 'Faculté de Médecine'
     when v_prefix = 'chef.medecine' then 'Médecine générale'
     when v_role = 'faculte' then 'Faculté des Sciences Exactes et Informatique'
     when v_role in ('ats', 'rectorat') then 'Administration'
     else 'Département d''Informatique'
   end
   order by id limit 1;

  insert into profiles (id, full_name, role, entity_id)
  values (
    p_id,
    coalesce(nullif(p_meta->>'full_name', ''), case
      when v_prefix = 'doyen.medecine' then 'Doyen – Faculté de Médecine'
      when v_prefix = 'chef.medecine' then 'Chef de Département – Médecine générale'
      when v_role = 'etudiant' then 'Étudiant Démo'
      when v_role = 'enseignant' then 'Enseignant Démo'
      when v_role = 'ats' then 'Agent ATS Démo'
      when v_role = 'chef_departement' then 'Chef de Département Démo'
      when v_role = 'faculte' then 'Doyen de la faculté Démo'
      else 'Rectorat Démo' end),
    v_role,
    v_entity
  )
  on conflict (id) do nothing;
end $$;

-- Création automatique dans auth.users si absent (mot de passe Demo2026!)
do $$
declare
  v_uid uuid;
  v_acc record;
begin
  for v_acc in
    select * from (values
      ('doyen.medecine@demo.dz', 'Doyen – Faculté de Médecine'),
      ('chef.medecine@demo.dz',  'Chef de Département – Médecine générale')
    ) as t(email, full_name)
  loop
    select id into v_uid from auth.users where lower(email) = lower(v_acc.email) limit 1;
    if v_uid is null then
      v_uid := gen_random_uuid();
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, confirmation_token, recovery_token
      ) values (
        '00000000-0000-0000-0000-000000000000',
        v_uid,
        'authenticated',
        'authenticated',
        v_acc.email,
        extensions.crypt('Demo2026!', extensions.gen_salt('bf')),
        now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('full_name', v_acc.full_name),
        now(),
        now(),
        '',
        ''
      );
    end if;

    perform public.ensure_profile(v_uid, v_acc.email, jsonb_build_object('full_name', v_acc.full_name));
  end loop;
exception
  when others then
    null;
end $$;

-- Rattacher et normaliser les profils si les comptes existent déjà
select public.ensure_profile(id, email, coalesce(raw_user_meta_data, '{}'::jsonb))
  from auth.users
 where lower(split_part(coalesce(email, ''), '@', 1)) in ('doyen.medecine', 'chef.medecine');

update public.profiles p
   set role = 'faculte'::public.app_role,
       full_name = case when p.full_name in ('Étudiant Démo', '') then 'Doyen – Faculté de Médecine' else p.full_name end,
       entity_id = (select id from public.entities where name = 'Faculté de Médecine' order by id limit 1)
  from auth.users u
 where u.id = p.id
   and lower(split_part(coalesce(u.email, ''), '@', 1)) = 'doyen.medecine';

update public.profiles p
   set role = 'chef_departement'::public.app_role,
       full_name = case when p.full_name in ('Étudiant Démo', '') then 'Chef de Département – Médecine générale' else p.full_name end,
       entity_id = (select id from public.entities where name = 'Médecine générale' order by id limit 1)
  from auth.users u
 where u.id = p.id
   and lower(split_part(coalesce(u.email, ''), '@', 1)) = 'chef.medecine';

-- ---------------------------------------------------------------------
-- 4. Helper interne pour récupérer l'entity_id du caller
-- ---------------------------------------------------------------------
create or replace function public.my_entity_id()
returns int
language sql
stable
security definer
set search_path = public
as $$
  select entity_id from public.profiles where id = auth.uid()
$$;

-- ---------------------------------------------------------------------
-- 5. RLS Scoping pour 'faculte' (Doyen)
-- ---------------------------------------------------------------------
drop policy if exists read_all on public.buildings;
create policy read_all on public.buildings
  for select to authenticated
  using (
    my_role() <> 'faculte'
    or faculty_id = my_entity_id()
  );

drop policy if exists read_all on public.rooms;
create policy read_all on public.rooms
  for select to authenticated
  using (
    my_role() <> 'faculte'
    or exists (
      select 1 from public.buildings b
       where b.id = rooms.building_id
         and b.faculty_id = my_entity_id()
    )
  );

drop policy if exists read_all on public.entities;
create policy read_all on public.entities
  for select to authenticated
  using (
    my_role() <> 'faculte'
    or id = my_entity_id()
    or parent_id = my_entity_id()
    or kind = 'administration'
  );

-- ---------------------------------------------------------------------
-- 6. RPC room_availability avec scope faculté + filtre p_faculty (rectorat)
-- ---------------------------------------------------------------------
drop function if exists public.room_availability(timestamptz, timestamptz, int, text[], int, room_type, boolean);
drop function if exists public.room_availability(timestamptz, timestamptz, int, text[], int, room_type, boolean, int);

create or replace function public.room_availability(
  p_start timestamptz default null,
  p_end timestamptz default null,
  p_min_capacity int default null,
  p_equipment text[] default '{}',
  p_building int default null,
  p_type room_type default null,
  p_only_free boolean default false,
  p_faculty int default null
)
returns table (
  room_id int,
  code text,
  building text,
  level int,
  type room_type,
  capacity_nominal int,
  capacity_max int,
  equipment text[],
  status room_status,
  availability text
)
language sql
stable
security definer
set search_path = public
as $$
  select * from (
    select
      r.id,
      r.code,
      b.name,
      r.level,
      r.type,
      r.capacity_nominal,
      r.capacity_max,
      r.equipment,
      r.status,
      case
        when r.status = 'maintenance' then 'maintenance'
        when p_start is not null and p_end is not null and exists (
          select 1 from bookings k
           where k.room_id = r.id
             and k.status in ('en_attente', 'confirmee')
             and k.start_at < p_end and k.end_at > p_start
        ) then 'occupe'
        else 'libre'
      end as availability
    from rooms r
    join buildings b on b.id = r.building_id
    where (p_min_capacity is null or r.capacity_max >= p_min_capacity)
      and r.equipment @> coalesce(p_equipment, '{}')
      and (p_building is null or r.building_id = p_building)
      and (p_type is null or r.type = p_type)
      and (
        my_role() <> 'faculte'
        or b.faculty_id = my_entity_id()
      )
      and (
        p_faculty is null
        or my_role() = 'faculte'
        or b.faculty_id = p_faculty
      )
  ) x
  where (not p_only_free or x.availability = 'libre')
  order by x.code;
$$;

grant execute on function public.room_availability(timestamptz, timestamptz, int, text[], int, room_type, boolean, int) to authenticated;

-- ---------------------------------------------------------------------
-- 7. RPC assign_rooms_entity : blocage strict multi-faculté pour Doyen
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
  v_my_entity_id int := my_entity_id();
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

  -- Contrôle strict de faculté pour un doyen
  if v_role = 'faculte' then
    if not (
      v_target.id = v_my_entity_id
      or (v_target.kind = 'departement' and v_target.parent_id = v_my_entity_id)
    ) then
      raise exception 'Accès refusé : entité cible hors de votre faculté';
    end if;

    if exists (
      select 1
        from rooms r
        join buildings b on b.id = r.building_id
       where r.id = any(p_room_ids)
         and b.faculty_id is distinct from v_my_entity_id
    ) then
      raise exception 'Accès refusé : vous ne pouvez pas modifier une salle d''une autre faculté';
    end if;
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
-- 8. Demandes à valider & Arbitrages : scope faculté pour Doyen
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
      or (c.role = 'ats' and room_ent.kind in ('faculte', 'administration'))
      or (c.role = 'faculte' and bld.faculty_id = c.entity_id and room_ent.kind in ('faculte', 'administration'))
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
  v_building_faculty_id int;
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

  select r.entity_id, e.kind, bld.faculty_id
    into v_room_entity_id, v_room_entity_kind, v_building_faculty_id
    from rooms r
    join buildings bld on bld.id = r.building_id
    left join entities e on e.id = r.entity_id
   where r.id = b.room_id;

  if v_role = 'chef_departement' and v_room_entity_id is distinct from v_entity_id then
    raise exception 'Accès refusé : salle hors de votre département';
  elsif v_role = 'ats' and coalesce(v_room_entity_kind, '') not in ('faculte', 'administration') then
    raise exception 'Accès refusé : cette salle est gérée par son département';
  elsif v_role = 'faculte' then
    if v_building_faculty_id is distinct from v_entity_id then
      raise exception 'Accès refusé : salle hors de votre faculté';
    end if;
    if coalesce(v_room_entity_kind, '') not in ('faculte', 'administration') then
      raise exception 'Accès refusé : cette salle est gérée par son département';
    end if;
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
        and (
          c.role = 'ats'
          or (c.role = 'faculte' and bld.faculty_id = c.entity_id)
        )
      )
      or (
        coalesce(room_ent.kind, 'departement') = 'departement'
        and disp.id is not null
        and req.entity_id is distinct from disp_req.entity_id
        and c.role = 'faculte'
        and bld.faculty_id = c.entity_id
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
  v_building_faculty_id int;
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

  select r.entity_id, e.kind, bld.faculty_id
    into v_room_entity_id, v_room_entity_kind, v_building_faculty_id
    from rooms r
    join buildings bld on bld.id = r.building_id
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

  if v_role = 'rectorat' then
    null;
  elsif v_role = 'faculte' and v_building_faculty_id is distinct from v_entity_id then
    raise exception 'Accès refusé : arbitrage hors de votre faculté';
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
-- 9. Dashboard Doyen : scopé à la faculté du Doyen (Rectorat voit tout)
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
  v_faculty_id int := my_entity_id();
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
      left join buildings bld on bld.id = r.building_id
      left join bookings b on b.room_id = r.id
      where e.kind in ('departement', 'faculte')
        and (
          v_role = 'rectorat'
          or e.id = v_faculty_id
          or (e.kind = 'departement' and e.parent_id = v_faculty_id)
        )
        and (
          r.id is null
          or v_role = 'rectorat'
          or bld.faculty_id = v_faculty_id
        )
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
        and (v_role = 'rectorat' or bld.faculty_id = v_faculty_id)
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

-- ---------------------------------------------------------------------
-- 10. Mise à jour de reset_demo() pour inclure doyen.medecine & chef.medecine
-- ---------------------------------------------------------------------
create or replace function public.reset_demo()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Africa/Algiers')::date;
  v_d0 date; v_d1 date; v_d2 date;
  v_student uuid; v_teacher uuid; v_ats uuid; v_chef uuid; v_rect uuid;
  v_doyen_med uuid; v_chef_med uuid;
  v_n int; v_have int; v_bookings int; v_tickets int;
begin
  -- S'assurer que les profils des comptes démo Médecine existent s'ils sont dans auth.users
  perform public.ensure_profile(id, email, coalesce(raw_user_meta_data, '{}'::jsonb))
    from auth.users
   where lower(split_part(coalesce(email, ''), '@', 1)) in ('doyen', 'faculte', 'doyen.medecine', 'chef.medecine');

  select id into v_student from profiles where role = 'etudiant'         order by id limit 1;
  select id into v_teacher from profiles where role = 'enseignant'       order by id limit 1;
  select id into v_ats     from profiles where role = 'ats'              order by id limit 1;
  select id into v_chef    from profiles where role = 'chef_departement' order by id limit 1;
  select id into v_rect    from profiles where role = 'rectorat'         order by id limit 1;

  select p.id into v_doyen_med
    from profiles p
    join auth.users u on u.id = p.id
   where lower(u.email) = 'doyen.medecine@demo.dz'
   limit 1;

  select p.id into v_chef_med
    from profiles p
    join auth.users u on u.id = p.id
   where lower(u.email) = 'chef.medecine@demo.dz'
   limit 1;

  if v_student is null or v_teacher is null or v_ats is null or v_chef is null or v_rect is null then
    raise exception 'Créez d''abord les comptes démo (Authentication -> Users), puis relancez select reset_demo();';
  end if;

  select min(v_today + g) into v_d0 from generate_series(1, 7) g
   where extract(dow from v_today + g) < 5;
  select min(v_today + g) into v_d1 from generate_series(1, 14) g
   where extract(dow from v_today + g) < 5 and v_today + g > v_d0;
  select min(v_today + g) into v_d2 from generate_series(1, 14) g
   where extract(dow from v_today + g) < 5 and v_today + g > v_d1;

  truncate notifications, ticket_events, tickets, bookings, audit_log restart identity;
  update rooms set status = 'disponible';
  update rooms set status = 'maintenance' where code in ('S8', 'B-104');

  -- Quelques réservations sur la Faculté de Médecine si les comptes existent
  if v_chef_med is not null then
    insert into bookings (room_id, requester_id, start_at, end_at, purpose, usage, headcount, status)
    select r.id, v_chef_med, demo_ts(v_d0, time '08:30'), demo_ts(v_d0, time '10:30'),
           'Anatomie – 1ère année Médecine', 'cours'::usage_type, 32, 'confirmee'::booking_status
      from rooms r where r.code = 'MED-101';
  end if;

  if v_doyen_med is not null then
    insert into bookings (room_id, requester_id, start_at, end_at, purpose, usage, headcount, status)
    select r.id, v_doyen_med, demo_ts(v_d1, time '10:00'), demo_ts(v_d1, time '12:00'),
           'Conseil de la Faculté de Médecine', 'reunion'::usage_type, 16, 'confirmee'::booking_status
      from rooms r where r.code = 'MED-R01';
  end if;

  select count(*) into v_have from bookings;
  select count(*) into v_n from rooms where status = 'disponible';

  insert into bookings (room_id, requester_id, start_at, end_at, purpose, usage, headcount, status)
  select c.room_id,
         (array[v_chef, v_ats, v_rect, v_teacher, v_chef])[1 + ((c.di + c.si + c.k) % 5)::int],
         demo_ts(c.d, c.t1), demo_ts(c.d, c.t2),
         concat(
           case c.usage when 'examen' then 'Examen' when 'libre' then 'Travail libre'
                        when 'reunion' then 'Réunion de service' when 'evenement' then 'Activité sportive'
                        else 'Cours' end,
           ' – ',
           c.code
         ),
         c.usage, greatest(5, floor(c.cap * 0.7))::int, 'confirmee'
  from (
    select r.id as room_id, r.code, r.type, r.capacity_nominal as cap, dd.d, dd.di, s.si, s.t1, s.t2, k.k,
           (case when r.type in ('salle_reunion', 'visio') then 'reunion'
                 when r.type = 'sport' then 'evenement'
                 when (dd.di + s.si + k.k) % 7 = 0  then 'examen'
                 when (dd.di + s.si + k.k) % 11 = 0 then 'libre'
                 else 'cours' end)::usage_type as usage
    from (select v_today + g as d, row_number() over (order by g) as di
            from generate_series(0, 13) g
           where extract(dow from v_today + g) < 5) dd
    cross join (values (0, time '08:00', time '09:30'), (1, time '09:45', time '11:15'),
                       (2, time '11:30', time '13:00'), (3, time '14:00', time '15:30'),
                       (4, time '15:45', time '17:15')) as s(si, t1, t2)
    cross join generate_series(0, 3) as k(k)
    join (select id, code, type, capacity_nominal,
                 row_number() over (order by code) - 1 as ri
            from rooms where status = 'disponible') r
      on r.ri = (dd.di * 5 + s.si + k.k * greatest(1, v_n / 4)) % greatest(1, v_n)
  ) c
  where not exists (
    select 1 from bookings b
     where b.room_id = c.room_id and b.status in ('en_attente', 'confirmee')
       and b.start_at < demo_ts(c.d, c.t2) and b.end_at > demo_ts(c.d, c.t1))
  order by md5(concat(c.d::text, c.si::text, c.k::text))
  limit greatest(120 - v_have, 0);

  select count(*) into v_bookings from bookings;
  select count(*) into v_tickets  from tickets;
  return format('Démo réinitialisée : %s réservations, %s tickets. Jour de démo (J0) = %s.',
                v_bookings, v_tickets, to_char(v_d0, 'DD/MM/YYYY'));
end $$;

revoke execute on function public.reset_demo() from public, anon, authenticated;
