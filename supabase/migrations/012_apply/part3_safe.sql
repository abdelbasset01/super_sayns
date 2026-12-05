-- Chef de département : affecter un cours à un enseignant dans une salle.
create or replace function public.chef_assign_course(
  p_teacher uuid, p_room int, p_start timestamptz, p_end timestamptz,
  p_purpose text, p_headcount int, p_equipment text[] default '{}'
) returns jsonb language plpgsql security definer set search_path=public as 'declare
 c profiles; t profiles; r rooms; re entities; fac int; rk int; nc int; nb int; bf bigint; bid bigint;
 eq text[] := coalesce(p_equipment,''{}''); sl text; al jsonb; st public.booking_status := ''confirmee'';
begin
 if auth.uid() is null then raise exception ''Authentification requise''; end if;
 select * into c from public.profiles where id=auth.uid();
 if c.role is distinct from ''chef_departement'' then raise exception ''Droits insuffisants''; end if;
 if p_start is null or p_end is null or p_end <= p_start then raise exception ''Créneau invalide''; end if;
 if p_headcount is null or p_headcount < 1 then raise exception ''Effectif invalide''; end if;
 select * into t from public.profiles where id=p_teacher;
 if not found or t.role <> ''enseignant'' or t.entity_id is distinct from c.entity_id then raise exception ''Enseignant invalide''; end if;
 select * into r from public.rooms where id=p_room;
 if not found then raise exception ''Salle introuvable''; end if;
 select * into re from public.entities where id=r.entity_id;
 select parent_id into fac from public.entities where id=c.entity_id;
 if not (r.entity_id=c.entity_id or (fac is not null and re.kind=''faculte'' and re.id=fac)) then raise exception ''Salle hors périmètre''; end if;
 select rank into rk from public.priority_rules where usage=''cours'';
 if rk is null then rk:=1; end if;
 perform pg_advisory_xact_lock(p_room);
 sl := concat(to_char(p_start at time zone ''Africa/Algiers'',''DD/MM/YYYY HH24:MI''),'' - '',to_char(p_end at time zone ''Africa/Algiers'',''HH24:MI''));
 al := public.find_alternatives(p_room,p_start,p_end,p_headcount,eq);
 if p_headcount > r.capacity_max then
  return jsonb_build_object(''status'',''refuse'',''code'',''capacite'',''message'',''Capacité maximale dépassée'',''alternatives'',al);
 end if;
 if exists (select 1 from unnest(eq) x where not (x = any(r.equipment))) then
  return jsonb_build_object(''status'',''refuse'',''code'',''equipement'',''message'',''Équipement requis manquant'',''alternatives'',al);
 end if;
 if r.status = ''maintenance'' then
  return jsonb_build_object(''status'',''conflit'',''code'',''maintenance'',''message'',''Salle en maintenance'',''alternatives'',al);
 end if;
 select count(*), count(*) filter (where pr.rank <= rk), min(b.id) into nc, nb, bf
 from public.bookings b join public.priority_rules pr on pr.usage=b.usage
 where b.room_id=p_room and b.status in (''en_attente'',''confirmee'') and b.start_at < p_end and b.end_at > p_start;
 if nc > 0 and nb > 0 then
  return jsonb_build_object(''status'',''refuse'',''code'',''occupe'',''message'',''Créneau déjà réservé'',''alternatives'',al);
 end if;
 if nc > 0 then st := ''arbitrage''; end if;
 begin
  insert into public.bookings(room_id,requester_id,start_at,end_at,purpose,usage,headcount,equipment,status,displaces_id,source)
  values (p_room,p_teacher,p_start,p_end,p_purpose,''cours'',p_headcount,eq,st,bf,''chef_affectation'') returning id into bid;
 exception when exclusion_violation then
  return jsonb_build_object(''status'',''conflit'',''code'',''occupe'',''message'',''Créneau déjà réservé'',''alternatives'',al);
 end;
 insert into public.audit_log(actor,action,entity,entity_id,reason)
 values (auth.uid(),''affectation_cours'',''booking'',bid,concat(''Affectation cours : '',coalesce(p_purpose,'''')));
 if nc > 0 then
  insert into public.notifications(user_id,title,body,booking_id)
  select distinct b.requester_id,''Créneau demandé par une réservation prioritaire'',concat(''Arbitrage en cours pour '',r.code,'' ('',sl,'')''),bid
  from public.bookings b where b.room_id=p_room and b.status in (''en_attente'',''confirmee'') and b.start_at < p_end and b.end_at > p_start;
  perform public.notify_room_managers(p_room,''Arbitrage requis'',concat(''Salle '',r.code,'' ('',sl,'')''),bid);
  return jsonb_build_object(''status'',''arbitrage'',''booking_id'',bid,''displaces_id'',bf,''message'',''Créneau occupé : arbitrage demandé'');
 end if;
 insert into public.notifications(user_id,title,body,booking_id)
 values (p_teacher,''Cours affecté'',concat(''Cours affecté : '',coalesce(nullif(trim(p_purpose),''''),''Cours''),'', salle '',r.code,'', '',sl),bid);
 return jsonb_build_object(''status'',''confirmee'',''booking_id'',bid,''message'',''Cours affecté et confirmé'');
end;
';

grant execute on function public.chef_assign_course(uuid, int, timestamptz, timestamptz, text, int, text[]) to authenticated;
