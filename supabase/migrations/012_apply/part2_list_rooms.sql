-- ---------------------------------------------------------------------
-- 2. List assignable rooms for a slot (chef's dept + usage commun of faculty)
--    Returns availability status and conflict details.
-- ---------------------------------------------------------------------
create or replace function public.list_rooms_for_assignment(
  p_start timestamptz,
  p_end timestamptz,
  p_headcount int default null,
  p_equipment text[] default '{}'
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
  room_status room_status,
  entity_kind text,
  entity_name text,
  availability text,
  conflict_booking_id bigint,
  conflict_usage usage_type,
  conflict_priority_rank int,
  conflict_status booking_status
)
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  v_caller profiles;
  v_faculty_id int;
begin
  select * into v_caller from public.profiles where id = auth.uid();
  if v_caller.role <> 'chef_departement' then
    raise exception 'Droits insuffisants';
  end if;

  select parent_id into v_faculty_id
    from public.entities
   where id = v_caller.entity_id;

  return query
  with scoped_rooms as (
    select
      r.id as rid,
      r.code as rcode,
      b.name as bname,
      r.level as rlevel,
      r.type as rtype,
      r.capacity_nominal as rcap_nom,
      r.capacity_max as rcap_max,
      r.equipment as reqp,
      r.status as rstatus,
      e.kind as ekind,
      e.name as ename
    from public.rooms r
    join public.buildings b on b.id = r.building_id
    left join public.entities e on e.id = r.entity_id
    where (
      r.entity_id = v_caller.entity_id
      or (
        v_faculty_id is not null
        and e.kind = 'faculte'
        and e.id = v_faculty_id
      )
    )
  ),
  conflicts as (
    -- pick the most blocking booking for the slot (highest priority = lowest rank)
    select distinct on (bk.room_id)
      bk.room_id,
      bk.id as bid,
      bk.usage as busage,
      pr.rank as brank,
      bk.status as bstatus
    from public.bookings bk
    join public.priority_rules pr on pr.usage = bk.usage
    where bk.status in ('en_attente', 'confirmee')
      and p_start is not null and p_end is not null
      and bk.start_at < p_end and bk.end_at > p_start
    order by bk.room_id, pr.rank asc, bk.created_at asc
  )
  select
    sr.rid,
    sr.rcode,
    sr.bname,
    sr.rlevel,
    sr.rtype,
    sr.rcap_nom,
    sr.rcap_max,
    sr.reqp,
    sr.rstatus,
    sr.ekind,
    sr.ename,
    case
      when sr.rstatus = 'maintenance' then 'maintenance'
      when p_start is not null and p_end is not null and c.bid is not null then 'occupe'
      else 'libre'
    end as availability,
    c.bid as conflict_booking_id,
    c.busage as conflict_usage,
    c.brank as conflict_priority_rank,
    c.bstatus as conflict_status
  from scoped_rooms sr
  left join conflicts c on c.room_id = sr.rid
  order by
    case
      when sr.rstatus <> 'maintenance'
        and (p_start is null or p_end is null or c.bid is null)
        and (p_headcount is null or sr.rcap_max >= p_headcount)
        and sr.reqp @> coalesce(p_equipment, '{}')
      then 0 else 1
    end,
    abs(sr.rcap_max - coalesce(p_headcount, sr.rcap_max)) asc,
    sr.rcode asc;
end;
$fn$;

grant execute on function public.list_rooms_for_assignment(timestamptz, timestamptz, int, text[]) to authenticated;
