-- Admin: update orders, read retail_products, retail_order_items, settlements
-- Run after 009. Idempotent.

-- 1. Admin can update any order (e.g. set status)
drop policy if exists "Admin can update all orders" on public.orders;
create policy "Admin can update all orders" on public.orders
  for update using (public.get_my_role() = 'admin');

-- 2. Admin can read all retail_products
drop policy if exists "Admin can read all retail products" on public.retail_products;
create policy "Admin can read all retail products" on public.retail_products
  for select using (public.get_my_role() = 'admin');

-- 3. Admin can read all retail_order_items
drop policy if exists "Admin can read all retail order items" on public.retail_order_items;
create policy "Admin can read all retail order items" on public.retail_order_items
  for select using (public.get_my_role() = 'admin');

-- 4. Admin can read all settlements (if table exists)
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'settlements') then
    execute 'drop policy if exists "Admin can read all settlements" on public.settlements';
    execute 'create policy "Admin can read all settlements" on public.settlements for select using (public.get_my_role() = ''admin'')';
  end if;
end $$;
