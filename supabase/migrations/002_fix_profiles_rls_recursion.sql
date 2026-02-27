-- Fix: "infinite recursion detected in policy for relation profiles"
-- Run this in Supabase SQL Editor. Then try logging in again.

-- 1. Helper that reads role without triggering RLS (breaks the recursion)
create or replace function public.get_my_role()
returns text as $$
  select role from public.profiles where id = auth.uid() limit 1;
$$ language sql security definer stable;

-- 2. Profiles: admin can read all (use function instead of subquery on profiles)
drop policy if exists "Admin can read all profiles" on public.profiles;
create policy "Admin can read all profiles" on public.profiles
  for select using (public.get_my_role() = 'admin');

-- 3. Gold rate: admin can update
drop policy if exists "Admin can update gold rate" on public.gold_rate;
create policy "Admin can update gold rate" on public.gold_rate
  for all using (public.get_my_role() = 'admin');

-- 4. Orders: admin can read all
drop policy if exists "Admin can read all orders" on public.orders;
create policy "Admin can read all orders" on public.orders
  for select using (public.get_my_role() = 'admin');

-- 5. Order items: admin can read (policy that had "exists ... profiles ... admin")
drop policy if exists "Read order items for own orders" on public.order_items;
create policy "Read order items for own orders" on public.order_items
  for select using (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
    or public.get_my_role() = 'admin'
    or exists (
      select 1 from public.products pr
      where pr.id = order_items.product_id and pr.wholesaler_id = auth.uid()
    )
  );
