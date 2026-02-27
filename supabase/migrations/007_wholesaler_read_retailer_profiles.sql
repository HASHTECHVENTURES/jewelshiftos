-- Fix: Wholesaler must be able to read retailer/customer profiles for orders that contain their products.
-- Without this, wholesaler Orders/Dashboard/Reports show "Unknown" for every retailer (RLS only allowed own profile + admin).
-- Run after 006. Idempotent.

drop policy if exists "Wholesaler can read profiles of order customers" on public.profiles;
create policy "Wholesaler can read profiles of order customers" on public.profiles
  for select using (
    public.get_my_role() = 'wholesaler'
    and id in (
      select o.user_id
      from public.orders o
      where exists (
        select 1 from public.order_items oi
        join public.products p on p.id = oi.product_id
        where oi.order_id = o.id and p.wholesaler_id = auth.uid()
      )
    )
  );
