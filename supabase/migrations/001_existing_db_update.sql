-- Run this in Supabase SQL Editor if you already ran the first schema and get "relation already exists"
-- This updates your existing tables to match the Wholesaler design (new product fields, order statuses)

-- 1. Profiles: add "name" if missing
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'name'
  ) then
    alter table public.profiles add column name text;
  end if;
end $$;

-- 2. Products: add new columns if you have the old schema (name, weight_gm, making_charge)
do $$
begin
  -- sku
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'sku') then
    alter table public.products add column sku text;
    update public.products set sku = 'JS-' || left(id::text, 8) where sku is null;
    alter table public.products alter column sku set not null;
  end if;
  -- category
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'category') then
    alter table public.products add column category text default 'Ring' not null;
    alter table public.products drop constraint if exists products_category_check;
    alter table public.products add constraint products_category_check check (category in ('Ring', 'Earrings', 'Necklace', 'Bracelet', 'Pendant', 'Bangle', 'Chain', 'Other'));
  end if;
  -- karat
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'karat') then
    alter table public.products add column karat text default '22K' not null;
    alter table public.products drop constraint if exists products_karat_check;
    alter table public.products add constraint products_karat_check check (karat in ('18K', '22K', '24K'));
  end if;
  -- gross_weight_gm / net_weight_gm (old schema had weight_gm)
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'gross_weight_gm') then
    alter table public.products add column gross_weight_gm numeric;
    alter table public.products add column net_weight_gm numeric;
    update public.products set gross_weight_gm = weight_gm, net_weight_gm = weight_gm where weight_gm is not null;
    update public.products set gross_weight_gm = 1, net_weight_gm = 1 where gross_weight_gm is null;
    alter table public.products alter column gross_weight_gm set not null;
    alter table public.products alter column net_weight_gm set not null;
    alter table public.products add constraint products_gross_weight_gm_check check (gross_weight_gm > 0);
    alter table public.products add constraint products_net_weight_gm_check check (net_weight_gm > 0);
  end if;
  -- stones
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'stones') then
    alter table public.products add column stones text;
  end if;
  -- image_url
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'image_url') then
    alter table public.products add column image_url text;
  end if;
  -- status
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'status') then
    alter table public.products add column status text default 'published' not null;
    alter table public.products drop constraint if exists products_status_check;
    alter table public.products add constraint products_status_check check (status in ('draft', 'published'));
  end if;
end $$;

-- If old schema had weight_gm, optionally drop it after migration (uncomment if you want):
-- alter table public.products drop column if exists weight_gm;

-- 3. Orders: update status constraint and add eta
do $$
declare r record;
begin
  update public.orders set status = 'new' where status = 'pending';
  for r in (
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey) and not a.attisdropped
    where c.conrelid = 'public.orders'::regclass and c.contype = 'c' and a.attname = 'status'
  )
  loop
    execute 'alter table public.orders drop constraint ' || quote_ident(r.conname);
  end loop;
  alter table public.orders add constraint orders_status_check check (status in ('new', 'accepted', 'in_production', 'shipped', 'delivered'));
end $$;

-- Add eta if missing
do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'eta') then
    alter table public.orders add column eta date;
  end if;
end $$;

-- 4. Fix products status default for new rows
alter table public.products alter column status set default 'draft';

-- 5. Update RLS: allow reading published products (drop old policy if exists and recreate)
drop policy if exists "Others can read products" on public.products;
create policy "Others can read published products" on public.products
  for select using (status = 'published');

-- 6. Wholesaler can read orders with their products (idempotent)
drop policy if exists "Wholesaler can read orders with their products" on public.orders;
create policy "Wholesaler can read orders with their products" on public.orders
  for select using (
    exists (
      select 1 from public.order_items oi
      join public.products pr on pr.id = oi.product_id
      where oi.order_id = orders.id and pr.wholesaler_id = auth.uid()
    )
  );
