-- =====================================================================
-- Migration 009 : Référentiel campus (Amphi 1..5, Bloc H1..H30, Bloc J,
-- Bloc K, Salles TP S1..S10) + Affectation des salles par spécialité et année
-- pour le Chef de département.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Table des affectations par spécialité et année (Chef de département)
-- ---------------------------------------------------------------------
create table if not exists public.department_room_allocations (
  id bigserial primary key,
  room_id int not null references public.rooms(id) on delete cascade,
  entity_id int not null references public.entities(id) on delete cascade,
  specialty text not null,
  academic_year text not null check (academic_year in ('L1', 'L2', 'L3', 'M1', 'M2')),
  subject_name text not null,
  teacher_id uuid references public.profiles(id) on delete set null,
  day_of_week int check (day_of_week is null or (day_of_week between 0 and 6)),
  start_time time,
  end_time time,
  notes text,
  assigned_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_dept_room_alloc_entity
  on public.department_room_allocations (entity_id, academic_year);

alter table public.department_room_allocations enable row level security;

do $$ begin
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public'
       and tablename = 'department_room_allocations'
       and policyname = 'read_dept_room_allocations'
  ) then
    create policy read_dept_room_allocations
      on public.department_room_allocations
      for select to authenticated
      using (true);
  end if;
end $$;

create or replace function public.assign_department_room_course(
  p_room_id int,
  p_specialty text,
  p_academic_year text,
  p_subject_name text,
  p_teacher_id uuid default null,
  p_day_of_week int default null,
  p_start_time time default null,
  p_end_time time default null,
  p_notes text default null
) returns public.department_room_allocations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role app_role;
  v_entity_id int;
  v_room rooms;
  v_row public.department_room_allocations;
begin
  select role, entity_id into v_role, v_entity_id
    from profiles
   where id = auth.uid();

  if v_role not in ('chef_departement', 'faculte', 'rectorat') then
    raise exception 'Droits insuffisants : réservé au Chef de département';
  end if;

  select * into v_room from rooms where id = p_room_id;
  if not found then
    raise exception 'Salle introuvable';
  end if;

  if v_role = 'chef_departement' and v_room.entity_id is distinct from v_entity_id then
    raise exception 'Accès refusé : cette salle n''appartient pas à votre département';
  end if;

  if coalesce(trim(p_specialty), '') = '' or coalesce(trim(p_subject_name), '') = '' then
    raise exception 'La spécialité et le module sont obligatoires';
  end if;

  if p_academic_year not in ('L1', 'L2', 'L3', 'M1', 'M2') then
    raise exception 'Année invalide (L1, L2, L3, M1 ou M2 attendue)';
  end if;

  insert into public.department_room_allocations (
    room_id,
    entity_id,
    specialty,
    academic_year,
    subject_name,
    teacher_id,
    day_of_week,
    start_time,
    end_time,
    notes,
    assigned_by
  )
  values (
    p_room_id,
    coalesce(v_room.entity_id, v_entity_id),
    trim(p_specialty),
    p_academic_year,
    trim(p_subject_name),
    p_teacher_id,
    p_day_of_week,
    p_start_time,
    p_end_time,
    nullif(trim(coalesce(p_notes, '')), ''),
    auth.uid()
  )
  returning * into v_row;

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    'affectation_cours_departement',
    'room',
    p_room_id,
    concat(p_academic_year, ' ', trim(p_specialty), ' — ', trim(p_subject_name))
  );

  return v_row;
end $$;

grant execute on function public.assign_department_room_course(
  int, text, text, text, uuid, int, time, time, text
) to authenticated;

create or replace function public.remove_department_room_allocation(p_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role app_role;
  v_entity_id int;
  v_alloc public.department_room_allocations;
begin
  select role, entity_id into v_role, v_entity_id
    from profiles
   where id = auth.uid();

  if v_role not in ('chef_departement', 'faculte', 'rectorat') then
    raise exception 'Droits insuffisants';
  end if;

  select * into v_alloc from public.department_room_allocations where id = p_id;
  if not found then
    raise exception 'Affectation introuvable';
  end if;

  if v_role = 'chef_departement' and v_alloc.entity_id is distinct from v_entity_id then
    raise exception 'Accès refusé : affectation hors de votre département';
  end if;

  delete from public.department_room_allocations where id = p_id;

  insert into audit_log(actor, action, entity, entity_id, reason)
  values (
    auth.uid(),
    'suppression_affectation_cours',
    'room',
    v_alloc.room_id,
    concat(v_alloc.academic_year, ' ', v_alloc.specialty, ' — ', v_alloc.subject_name)
  );
end $$;

grant execute on function public.remove_department_room_allocation(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Nouveaux bâtiments & salles UBMA (Amphi 1..5, H1..H30, J1..J10,
--    K1..K10, Salles TP S1..S10)
-- ---------------------------------------------------------------------
insert into public.buildings (name, entity_id)
select v.name, (select id from public.entities where kind = 'faculte' order by id limit 1)
from (values
  ('Bloc Amphis'),
  ('Bloc H'),
  ('Bloc J'),
  ('Bloc K'),
  ('Bloc TP')
) as v(name)
where not exists (select 1 from public.buildings b where b.name = v.name);

do $$
declare
  v_fac_id int;
  v_info_id int;
  v_math_id int;
  v_phys_id int;
  v_bld_amphi int;
  v_bld_h int;
  v_bld_j int;
  v_bld_k int;
  v_bld_tp int;
  i int;
  v_ent int;
  v_old_r record;
  v_new_r_id int;
begin
  select id into v_fac_id  from public.entities where kind = 'faculte' order by id limit 1;
  select id into v_info_id from public.entities where name = 'Département d''Informatique' order by id limit 1;
  select id into v_math_id from public.entities where name = 'Département de Mathématiques' order by id limit 1;
  select id into v_phys_id from public.entities where name = 'Département de Physique' order by id limit 1;

  select id into v_bld_amphi from public.buildings where name = 'Bloc Amphis' order by id limit 1;
  select id into v_bld_h     from public.buildings where name = 'Bloc H' order by id limit 1;
  select id into v_bld_j     from public.buildings where name = 'Bloc J' order by id limit 1;
  select id into v_bld_k     from public.buildings where name = 'Bloc K' order by id limit 1;
  select id into v_bld_tp    from public.buildings where name = 'Bloc TP' order by id limit 1;

  -- Amphi 1 .. Amphi 5
  for i in 1..5 loop
    v_ent := case i
      when 1 then v_info_id
      when 2 then v_math_id
      when 3 then v_phys_id
      else v_fac_id
    end;
    insert into public.rooms (code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status)
    values (
      concat('Amphi ', i),
      v_bld_amphi,
      case when i <= 3 then 0 else 1 end,
      'amphi',
      case when i <= 2 then 280 when i <= 4 then 200 else 160 end,
      case when i <= 2 then 310 when i <= 4 then 220 else 180 end,
      array['projecteur', 'climatisation', 'acces_pmr', 'reseau'],
      v_ent,
      'disponible'
    )
    on conflict (code) do nothing;
  end loop;

  -- Bloc H : H1 .. H30 (Salles TD)
  for i in 1..30 loop
    v_ent := case (i - 1) % 3
      when 0 then v_info_id
      when 1 then v_math_id
      else v_phys_id
    end;
    insert into public.rooms (code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status)
    values (
      concat('H', i),
      v_bld_h,
      (i - 1) / 10,
      'salle_td_tp',
      case when i % 5 = 0 then 50 else 36 end,
      case when i % 5 = 0 then 55 else 42 end,
      case when i % 2 = 0
        then array['projecteur', 'climatisation', 'reseau']
        else array['projecteur', 'acces_pmr']
      end,
      v_ent,
      'disponible'
    )
    on conflict (code) do nothing;
  end loop;

  -- Bloc J : J1 .. J10 (Salles TD)
  for i in 1..10 loop
    v_ent := case (i - 1) % 3
      when 0 then v_info_id
      when 1 then v_math_id
      else v_phys_id
    end;
    insert into public.rooms (code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status)
    values (
      concat('J', i),
      v_bld_j,
      case when i <= 5 then 0 else 1 end,
      'salle_td_tp',
      40,
      45,
      array['projecteur', 'reseau'],
      v_ent,
      'disponible'
    )
    on conflict (code) do nothing;
  end loop;

  -- Bloc K : K1 .. K10 (Salles TD)
  for i in 1..10 loop
    v_ent := case (i - 1) % 3
      when 0 then v_info_id
      when 1 then v_math_id
      else v_phys_id
    end;
    insert into public.rooms (code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status)
    values (
      concat('K', i),
      v_bld_k,
      case when i <= 5 then 0 else 1 end,
      'salle_td_tp',
      38,
      44,
      array['projecteur', 'climatisation'],
      v_ent,
      'disponible'
    )
    on conflict (code) do nothing;
  end loop;

  -- Salles TP : S1 .. S10
  for i in 1..10 loop
    v_ent := case (i - 1) % 3
      when 0 then v_info_id
      when 1 then v_math_id
      else v_phys_id
    end;
    insert into public.rooms (code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status)
    values (
      concat('S', i),
      v_bld_tp,
      case when i <= 5 then 0 else 1 end,
      'labo',
      24,
      28,
      array['projecteur', 'climatisation', 'reseau'],
      v_ent,
      case when i = 8 then 'maintenance'::room_status else 'disponible'::room_status end
    )
    on conflict (code) do nothing;
  end loop;

  -- Migrer les anciennes réservations/tickets des anciennes salles (AMPHI-A*, A-*, C-L*)
  -- vers les nouvelles salles puis supprimer les anciennes salles pédagogiques
  for v_old_r in
    select id, code, type, row_number() over (order by code) as rn
      from public.rooms
     where code like 'AMPHI-A%'
        or code like 'A-%'
        or code like 'C-L%'
  loop
    if v_old_r.code like 'AMPHI-A%' then
      select id into v_new_r_id from public.rooms where code = concat('Amphi ', least(5, ((v_old_r.rn - 1) % 5) + 1)) limit 1;
    elsif v_old_r.code like 'C-L%' then
      select id into v_new_r_id from public.rooms where code = concat('S', least(10, ((v_old_r.rn - 1) % 10) + 1)) limit 1;
    else
      select id into v_new_r_id from public.rooms where code = concat('H', least(30, ((v_old_r.rn - 1) % 30) + 1)) limit 1;
    end if;

    if v_new_r_id is not null then
      -- Annuler d'éventuels chevauchements avant de réaffecter le room_id
      update public.bookings b
         set status = 'annulee'
       where b.room_id = v_old_r.id
         and b.status in ('en_attente', 'confirmee')
         and exists (
           select 1 from public.bookings x
            where x.room_id = v_new_r_id
              and x.status in ('en_attente', 'confirmee')
              and x.start_at < b.end_at
              and x.end_at > b.start_at
         );

      update public.bookings set room_id = v_new_r_id where room_id = v_old_r.id;
      update public.tickets  set room_id = v_new_r_id where room_id = v_old_r.id;
    end if;

    delete from public.rooms where id = v_old_r.id;
  end loop;

  -- Supprimer l'ancien bâtiment 'Bloc A – Pédagogique' s'il n'a plus de salles
  delete from public.buildings b
   where b.name = 'Bloc A – Pédagogique'
     and not exists (select 1 from public.rooms r where r.building_id = b.id);
end $$;
