-- Fix 500 on profiles SELECT: move "wholesaler visible profile ids" into a security definer function
-- so policy evaluation cannot throw (e.g. missing tables or RLS issues in subquery).
-- Run after 007. Idempotent.

create or replace function public.get_wholesaler_visible_profile_ids()
returns setof uuid
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  return query
  select distinct o.user_id
  from public.orders o
  where exists (
    select 1 from public.order_items oi
    join public.products p on p.id = oi.product_id
    where oi.order_id = o.id and p.wholesaler_id = auth.uid()
  );
exception when others then
  return; -- return empty set so policy does not allow extra rows; "own profile" still works
end;
$$;

drop policy if exists "Wholesaler can read profiles of order customers" on public.profiles;
create policy "Wholesaler can read profiles of order customers" on public.profiles
  for select using (
    public.get_my_role() = 'wholesaler'
    and id in (select public.get_wholesaler_visible_profile_ids())
  );
