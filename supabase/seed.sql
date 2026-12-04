-- =====================================================================
-- R13 – Données de démo. À lancer APRÈS schema.sql (SQL Editor Supabase).
-- Ordre : 1) schema.sql  2) ce fichier  3) créer les 5 comptes  4) select reset_demo();
-- Comptes (Authentication -> Users -> Add user, cocher "Auto Confirm User") :
--   etudiant@demo.dz  enseignant@demo.dz  ats@demo.dz
--   chef_departement@demo.dz  rectorat@demo.dz
-- =====================================================================

-- ------------------------------------------------- profils automatiques
create or replace function ensure_profile(p_id uuid, p_email text, p_meta jsonb default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare
  v_prefix text := split_part(coalesce(p_email, ''), '@', 1);
  v_role app_role;
  v_entity int;
begin
  v_role := case
    when v_prefix in ('etudiant', 'enseignant', 'ats', 'chef_departement', 'rectorat')
      then v_prefix::app_role
    else 'etudiant'::app_role
  end;

  select id into v_entity from entities
   where name = case when v_role in ('ats', 'rectorat') then 'Administration'
                     else 'Département d''Informatique' end
   order by id limit 1;

  insert into profiles (id, full_name, role, entity_id)
  values (
    p_id,
    coalesce(nullif(p_meta->>'full_name', ''), case v_role
      when 'etudiant' then 'Étudiant Démo'
      when 'enseignant' then 'Enseignant Démo'
      when 'ats' then 'Agent ATS Démo'
      when 'chef_departement' then 'Chef de Département Démo'
      else 'Rectorat Démo' end),
    v_role,
    v_entity
  )
  on conflict (id) do nothing;
end $$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform ensure_profile(new.id, new.email, coalesce(new.raw_user_meta_data, '{}'::jsonb));
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

revoke execute on function ensure_profile(uuid, text, jsonb), handle_new_user()
  from public, anon, authenticated;

-- comptes déjà créés avant l'exécution de ce fichier
select ensure_profile(id, email, coalesce(raw_user_meta_data, '{}'::jsonb)) from auth.users;

-- ------------------------------------------------------------ structure
insert into entities (name, kind)
select v.name, v.kind from (values
  ('Faculté des Sciences Exactes et Informatique', 'faculte'),
  ('Département d''Informatique',  'departement'),
  ('Département de Mathématiques', 'departement'),
  ('Département de Physique',      'departement'),
  ('Administration',               'administration')
) as v(name, kind)
where not exists (select 1 from entities e where e.name = v.name);

insert into buildings (name, entity_id)
select v.name, (select id from entities where name = 'Faculté des Sciences Exactes et Informatique')
from (values
  ('Bloc A – Pédagogique'),
  ('Bloc B – Administration & Réunions'),
  ('Bloc C – Laboratoires & Sport')
) as v(name)
where not exists (select 1 from buildings b where b.name = v.name);

-- ------------------------------------------------------------- 40 salles
insert into rooms (code, building_id, level, type, capacity_nominal, capacity_max, equipment, entity_id, status)
select v.code, b.id, v.lvl, v.type::room_type, v.cap, ceil(v.cap * 1.1)::int,
       array_remove(array[
         case when v.proj then 'projecteur' end,
         case when v.tbi  then 'tbi' end,
         case when v.clim then 'climatisation' end,
         case when v.pmr  then 'acces_pmr' end,
         case when v.net  then 'reseau' end], null),
       e.id, v.status::room_status
from (values
  ('AMPHI-A1','A','INFO','amphi',      300,0, true, false,true, true, true, 'disponible'),
  ('AMPHI-A2','A','MATH','amphi',      200,0, true, false,true, true, true, 'disponible'),
  ('AMPHI-A3','A','PHYS','amphi',      150,1, true, false,false,false,true, 'disponible'),
  ('A-001','A','INFO','salle_td_tp',    70,0, true, true, true, true, true, 'disponible'),
  ('A-002','A','MATH','salle_td_tp',    55,0, true, false,true, true, true, 'disponible'),
  ('A-003','A','PHYS','salle_td_tp',    38,0, true, false,false,true, true, 'disponible'),
  ('A-004','A','INFO','salle_td_tp',    36,0, false,false,true, true, false,'disponible'),
  ('A-101','A','INFO','salle_td_tp',    45,1, true, true, true, true, true, 'disponible'),
  ('A-102','A','INFO','salle_td_tp',    40,1, true, false,false,true, true, 'disponible'),
  ('A-103','A','INFO','salle_td_tp',    60,1, true, true, true, true, true, 'disponible'),
  ('A-104','A','MATH','salle_td_tp',    35,1, false,false,false,true, false,'disponible'),
  ('A-105','A','MATH','salle_td_tp',    50,1, true, false,true, true, true, 'disponible'),
  ('A-106','A','MATH','salle_td_tp',    42,1, true, false,false,false,true, 'disponible'),
  ('A-201','A','PHYS','salle_td_tp',    48,2, true, true, false,false,true, 'disponible'),
  ('A-202','A','PHYS','salle_td_tp',    30,2, false,false,false,false,false,'disponible'),
  ('A-203','A','INFO','salle_td_tp',    30,2, true, false,false,false,true, 'disponible'),
  ('A-204','A','INFO','salle_td_tp',    28,2, false,true, false,false,true, 'disponible'),
  ('A-205','A','MATH','salle_td_tp',    32,2, true, false,true, false,false,'disponible'),
  ('A-206','A','MATH','salle_td_tp',    25,2, false,false,false,false,false,'disponible'),
  ('B-001','B','ADM', 'salle_reunion',  30,0, true, true, true, true, true, 'disponible'),
  ('B-002','B','ADM', 'salle_reunion',  20,0, true, false,true, true, true, 'disponible'),
  ('B-003','B','INFO','salle_reunion',  12,0, false,true, true, true, true, 'disponible'),
  ('B-004','B','MATH','salle_reunion',  10,0, false,false,true, true, false,'disponible'),
  ('B-101','B','ADM', 'salle_reunion',  16,1, true, false,true, false,true, 'disponible'),
  ('B-102','B','PHYS','salle_reunion',  12,1, false,true, false,false,true, 'disponible'),
  ('B-103','B','ADM', 'salle_reunion',   8,1, false,false,true, false,true, 'disponible'),
  ('B-104','B','ADM', 'salle_reunion',  15,1, true, false,true, false,false,'maintenance'),
  ('B-V01','B','ADM', 'visio',          12,1, true, true, true, true, true, 'disponible'),
  ('B-V02','B','ADM', 'visio',          20,1, true, true, true, true, true, 'disponible'),
  ('C-L01','C','INFO','labo',           24,0, true, false,true, true, true, 'disponible'),
  ('C-L02','C','INFO','labo',           24,0, true, false,true, false,true, 'disponible'),
  ('C-L03','C','INFO','labo',           20,1, false,false,true, false,true, 'disponible'),
  ('C-L04','C','MATH','labo',           20,1, true, false,false,false,true, 'disponible'),
  ('C-L05','C','PHYS','labo',           18,0, false,false,false,true, false,'disponible'),
  ('C-L06','C','PHYS','labo',           18,0, false,false,false,false,false,'disponible'),
  ('C-L07','C','PHYS','labo',           16,1, true, false,true, false,true, 'disponible'),
  ('C-L08','C','PHYS','labo',           16,1, false,false,false,false,false,'maintenance'),
  ('C-S01','C','ADM', 'sport',          80,0, false,false,false,true, false,'disponible'),
  ('C-S02','C','ADM', 'sport',          40,0, false,false,false,true, false,'disponible'),
  ('C-S03','C','ADM', 'sport',         120,0, false,false,false,true, false,'disponible')
) as v(code, bld, dept, type, cap, lvl, proj, tbi, clim, pmr, net, status)
join buildings b on split_part(b.name, ' ', 2) = v.bld
join entities  e on e.name = case v.dept
       when 'INFO' then 'Département d''Informatique'
       when 'MATH' then 'Département de Mathématiques'
       when 'PHYS' then 'Département de Physique'
       else 'Administration' end
on conflict (code) do nothing;

-- ------------------------------------------------------ helper horaire
create or replace function demo_ts(d date, t time) returns timestamptz
language sql immutable as $$ select (d + t) at time zone 'Africa/Algiers' $$;

-- ------------------------------------------------------------ reset_demo
create or replace function reset_demo() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_today date := (now() at time zone 'Africa/Algiers')::date;
  v_d0 date; v_d1 date; v_d2 date;
  v_student uuid; v_teacher uuid; v_ats uuid; v_chef uuid; v_rect uuid;
  v_n int; v_have int; v_bookings int; v_tickets int;
begin
  select id into v_student from profiles where role = 'etudiant'         order by id limit 1;
  select id into v_teacher from profiles where role = 'enseignant'       order by id limit 1;
  select id into v_ats     from profiles where role = 'ats'              order by id limit 1;
  select id into v_chef    from profiles where role = 'chef_departement' order by id limit 1;
  select id into v_rect    from profiles where role = 'rectorat'         order by id limit 1;
  if v_student is null or v_teacher is null or v_ats is null or v_chef is null or v_rect is null then
    raise exception 'Créez d''abord les 5 comptes démo (Authentication -> Users), puis relancez select reset_demo();';
  end if;

  select min(v_today + g) into v_d0 from generate_series(1, 7) g
   where extract(dow from v_today + g) < 5;
  select min(v_today + g) into v_d1 from generate_series(1, 14) g
   where extract(dow from v_today + g) < 5 and v_today + g > v_d0;
  select min(v_today + g) into v_d2 from generate_series(1, 14) g
   where extract(dow from v_today + g) < 5 and v_today + g > v_d1;

  truncate notifications, ticket_events, tickets, bookings, audit_log restart identity;
  update rooms set status = 'disponible';
  update rooms set status = 'maintenance' where code in ('C-L08', 'B-104');

  insert into bookings (room_id, requester_id, start_at, end_at, purpose, usage, headcount, status, decision_reason)
  select r.id, e.req, demo_ts(e.d, e.t1), demo_ts(e.d, e.t2), e.purpose,
         e.usage::usage_type, e.hc, e.status::booking_status, e.reason
  from (values
    ('A-105',    v_d0, time '14:00', time '16:00', 'Réunion pédagogique – Département de Mathématiques', 'reunion',    20,  'confirmee',  null::text, v_chef),
    ('A-103',    v_d1, time '09:45', time '11:15', 'Cours Réseaux – L3 Informatique',                    'cours',      55,  'confirmee',  null, v_teacher),
    ('A-103',    v_d1, time '14:00', time '15:30', 'TD Systèmes d''exploitation – L2',                   'cours',      50,  'confirmee',  null, v_teacher),
    ('A-101',    v_d2, time '08:00', time '09:30', 'Algorithmique – L1 Informatique',                    'cours',      45,  'confirmee',  null, v_teacher),
    ('A-206',    v_d2, time '14:00', time '16:00', 'Révision en groupe',                                 'libre',      10,  'en_attente', null, v_student),
    ('A-202',    v_d1, time '16:00', time '17:30', 'Travail de groupe – projet de fin d''études',        'libre',      12,  'en_attente', null, v_student),
    ('B-003',    v_d2, time '10:00', time '11:30', 'Réunion du club scientifique',                       'reunion',     8,  'en_attente', null, v_student),
    ('A-205',    v_d0, time '10:00', time '12:00', 'Séance de travail',                                  'libre',      15,  'refusee',    'Salle réservée pour un cours', v_student),
    ('A-104',    v_d1, time '08:00', time '09:30', 'Réunion de laboratoire',                             'reunion',    10,  'annulee',    'Annulée par le demandeur', v_teacher),
    ('AMPHI-A1', v_d2, time '09:00', time '12:00', 'Cérémonie de remise des diplômes',                   'evenement', 250,  'confirmee',  null, v_rect),
    ('B-001',    v_d1, time '10:00', time '12:00', 'Conseil de faculté',                                 'reunion',    25,  'confirmee',  null, v_rect)
  ) as e(code, d, t1, t2, purpose, usage, hc, status, reason, req)
  join rooms r on r.code = e.code;

  select count(*) into v_have from bookings;
  select count(*) into v_n from rooms where status = 'disponible';

  insert into bookings (room_id, requester_id, start_at, end_at, purpose, usage, headcount, status)
  select c.room_id,
         (array[v_chef, v_ats, v_rect, v_teacher, v_chef])[1 + ((c.di + c.si + c.k) % 5)::int],
         demo_ts(c.d, c.t1), demo_ts(c.d, c.t2),
         case c.usage when 'examen' then 'Examen' when 'libre' then 'Travail libre'
                      when 'reunion' then 'Réunion de service' when 'evenement' then 'Activité sportive'
                      else 'Cours' end || ' – ' || c.code,
         c.usage, greatest(5, floor(c.cap * 0.7))::int, 'confirmee'
  from (
    select r.id as room_id, r.code, r.cap, dd.d, dd.di, s.si, s.t1, s.t2, k.k,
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
    join (select id, code, type, capacity_nominal as cap,
                 row_number() over (order by code) - 1 as ri
            from rooms where status = 'disponible') r
      on r.ri = (dd.di * 5 + s.si + k.k * (v_n / 4)) % v_n
    where not (r.code in ('A-101', 'A-105') and dd.d = v_d0)
      and not (r.code = 'A-103' and dd.d in (v_d0, v_d1))
  ) c
  where not exists (
    select 1 from bookings b
     where b.room_id = c.room_id and b.status in ('en_attente', 'confirmee')
       and b.start_at < demo_ts(c.d, c.t2) and b.end_at > demo_ts(c.d, c.t1))
  order by md5(c.d::text || c.si::text || c.k::text)
  limit greatest(150 - v_have, 0);

  with t as (
    insert into tickets (room_id, reporter_id, description, category_id, status, progress,
                         provider, quote, final_cost, planned_start, planned_end, created_at)
    select r.id, x.rep, x.descr,
           (select mc.id from maintenance_categories mc where mc.code = case x.ord
              when 1 then 'audiovisual'
              when 2 then 'building_plumbing'
              when 3 then 'it_network'
              when 4 then 'lab_sports'
              when 5 then 'hvac'
              when 6 then 'carpentry_glazing'
              when 7 then 'audiovisual'
              when 8 then 'carpentry_glazing'
              when 9 then 'audiovisual'
              when 10 then 'electrical'
            end),
           x.st::ticket_status, x.prog,
           x.prov, x.quote, x.cost, x.ps, x.pe, now() - x.age
    from (values
      (1,  'A-204',    v_student, 'Le projecteur ne s''allume plus',                  'haute',    'signale',   0,   null::text,              null::numeric, null::numeric, null::timestamptz, null::timestamptz, interval '3 hours'),
      (2,  'A-202',    v_teacher, 'Fuite d''eau au plafond près de la fenêtre',        'critique', 'signale',   0,   null,                    null,          null,          null,              null,              interval '1 day'),
      (3,  'C-L03',    v_teacher, 'Prise réseau défectueuse au poste 12',              'normale',  'signale',   0,   null,                    null,          null,          null,              null,              interval '2 days'),
      (4,  'C-L08',    v_teacher, 'Hotte aspirante hors service',                      'haute',    'planifie',  0,   'Sté ChimiVent',         45000,         null,          demo_ts(v_d0, time '08:00'), demo_ts(v_d0 + 3, time '17:00'), interval '2 days'),
      (5,  'B-104',    v_teacher, 'Climatisation : compresseur à remplacer',           'haute',    'en_cours',  40,  'Maintenance interne ATS', 18000,       null,          demo_ts(v_today - 1, time '08:00'), demo_ts(v_d0, time '17:00'), interval '4 days'),
      (6,  'A-106',    v_student, 'Tableau blanc fissuré',                             'faible',   'resolu',    100, 'Maintenance interne ATS', null,        6500,          demo_ts(v_today - 6, time '08:00'), demo_ts(v_today - 5, time '12:00'), interval '8 days'),
      (7,  'AMPHI-A3', v_teacher, 'Micro sans fil : pas de son',                       'normale',  'resolu',    100, 'Sté SonoPro',           12000,         11000,         demo_ts(v_today - 8, time '08:00'), demo_ts(v_today - 7, time '12:00'), interval '10 days'),
      (8,  'A-205',    v_student, 'Chaise cassée au premier rang',                     'faible',   'clos',      100, 'Maintenance interne ATS', null,        0,             demo_ts(v_today - 13, time '08:00'), demo_ts(v_today - 13, time '12:00'), interval '15 days'),
      (9,  'B-001',    v_teacher, 'Vidéoprojecteur à recalibrer',                      'normale',  'clos',      100, 'Maintenance interne ATS', null,        0,             demo_ts(v_today - 18, time '08:00'), demo_ts(v_today - 18, time '12:00'), interval '20 days'),
      (10, 'C-S01',    v_teacher, 'Éclairage défectueux au-dessus du terrain',         'faible',   'clos',      100, 'Sté ÉlecPlus',          9000,          8200,          demo_ts(v_today - 22, time '08:00'), demo_ts(v_today - 21, time '12:00'), interval '25 days')
    ) as x(ord, code, rep, descr, urg, st, prog, prov, quote, cost, ps, pe, age)
    join rooms r on r.code = x.code
    order by x.ord
    returning id, status, progress, created_at, reporter_id, provider
  )
  insert into ticket_events (ticket_id, status, progress, note, actor, created_at)
  select id, 'signale'::ticket_status, 0, 'Panne signalée', reporter_id, created_at from t
  union all
  select id, 'planifie'::ticket_status, 0, 'Intervention planifiée (' || coalesce(provider, 'interne') || ')',
         v_ats, created_at + interval '4 hours'
    from t where status in ('planifie', 'en_cours', 'resolu', 'clos')
  union all
  select id, 'en_cours'::ticket_status, case when status = 'en_cours' then progress else 50 end,
         'Travaux en cours', v_ats, created_at + interval '1 day'
    from t where status in ('en_cours', 'resolu', 'clos')
  union all
  select id, 'resolu'::ticket_status, 100, 'Réparation terminée', v_ats, created_at + interval '2 days'
    from t where status in ('resolu', 'clos')
  union all
  select id, 'clos'::ticket_status, 100, 'Ticket clos', v_ats, created_at + interval '3 days'
    from t where status = 'clos';

  delete from notifications;
  insert into notifications (user_id, title, body, booking_id)
  select p.id, 'Réservation à valider', 'Salle ' || r.code, b.id
    from bookings b join rooms r on r.id = b.room_id
    cross join profiles p
   where b.status = 'en_attente' and p.role in ('ats', 'chef_departement');

  insert into notifications (user_id, title, body, ticket_id)
  select p.id, 'Nouvelle panne ' || t.number, t.description, t.id
    from tickets t cross join profiles p
   where t.status = 'signale' and p.role in ('ats', 'chef_departement');

  select count(*) into v_bookings from bookings;
  select count(*) into v_tickets  from tickets;
  return format('Démo réinitialisée : %s réservations, %s tickets. Jour de démo (J0) = %s.',
                v_bookings, v_tickets, to_char(v_d0, 'DD/MM/YYYY'));
end $$;

revoke execute on function reset_demo() from public, anon, authenticated;
