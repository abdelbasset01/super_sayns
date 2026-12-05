-- =====================================================================
-- 012_chef_affectation_cours.sql
-- Chef de departement: assign a lesson to a teacher in a room.
-- The booking belongs to the teacher. Additive only.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. List teachers of the chef's own department
-- ---------------------------------------------------------------------
create or replace function public.list_dept_teachers_for_chef()
returns table (
  id uuid,
  full_name text,
  email text
)
language sql
stable
security definer
set search_path = public
as $fn$
  select p.id, p.full_name, u.email::text
  from public.profiles p
  join public.entities e_chef on e_chef.id = (select entity_id from public.profiles where id = auth.uid())
  join public.profiles caller on caller.id = auth.uid()
  left join auth.users u on u.id = p.id
  where caller.role = 'chef_departement'
    and p.role = 'enseignant'
    and p.entity_id = caller.entity_id
  order by p.full_name;
$fn$;

grant execute on function public.list_dept_teachers_for_chef() to authenticated;
