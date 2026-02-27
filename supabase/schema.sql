-- JewelShift MVP Schema (fresh install)
-- Run this in Supabase Dashboard → SQL Editor only when the project has NO tables yet.
-- If you get "relation already exists", run supabase/migrations/001_existing_db_update.sql instead.

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Profiles (extends Supabase auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text,
  role text not null check (role in ('admin', 'wholesaler', 'retailer', 'customer')),
  created_at timestamptz default now()
);

-- Gold rate (single row for MVP; admin updates)
create table if not exists public.gold_rate (
  id uuid primary key default uuid_generate_v4(),
  rate_per_gm numeric not null default 0,
  updated_at timestamptz default now(),
  updated_by uuid references auth.users(id)
);

insert into public.gold_rate (rate_per_gm) select 7240 where not exists (select 1 from public.gold_rate limit 1);

-- Products (wholesaler catalog - matching design fields)
create table if not exists public.products (
  id uuid primary key default uuid_generate_v4(),
  wholesaler_id uuid not null references auth.users(id) on delete cascade,
  sku text not null,
  name text not null,
  description text,
  category text not null check (category in ('Ring', 'Earrings', 'Necklace', 'Bracelet', 'Pendant', 'Bangle', 'Chain', 'Other')),
  karat text not null check (karat in ('18K', '22K', '24K')),
  gross_weight_gm numeric not null check (gross_weight_gm > 0),
  net_weight_gm numeric not null check (net_weight_gm > 0),
  stones text,
  making_charge numeric not null default 0,
  image_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz default now()
);

-- Orders (retailer or customer places)
create table if not exists public.orders (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role_at_order text not null check (role_at_order in ('retailer', 'customer')),
  status text not null default 'new' check (status in ('new', 'accepted', 'in_production', 'shipped', 'delivered')),
  eta date,
  created_at timestamptz default now()
);

-- Order items (snapshot price at order time)
create table if not exists public.order_items (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity int not null check (quantity > 0),
  unit_price_at_order numeric not null,
  gold_rate_at_order numeric not null
);

-- Trigger: create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'role', 'retailer'));
  return new;
end;
$$ language plpgsql security definer;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helper: get current user's role without triggering RLS (avoids infinite recursion in policies)
create or replace function public.get_my_role()
returns text as $$
  select role from public.profiles where id = auth.uid() limit 1;
$$ language sql security definer stable;

-- RLS
alter table public.profiles enable row level security;
alter table public.gold_rate enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Profiles: users can read own; admin can read all
drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "Admin can read all profiles" on public.profiles;
create policy "Admin can read all profiles" on public.profiles
  for select using (public.get_my_role() = 'admin');

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

-- Gold rate: admin can update; all authenticated can read
drop policy if exists "Anyone can read gold rate" on public.gold_rate;
create policy "Anyone can read gold rate" on public.gold_rate
  for select to authenticated using (true);

drop policy if exists "Admin can update gold rate" on public.gold_rate;
create policy "Admin can update gold rate" on public.gold_rate
  for all using (public.get_my_role() = 'admin');

-- Products: wholesaler CRUD own; retailer/customer/admin read all published
drop policy if exists "Wholesaler can manage own products" on public.products;
create policy "Wholesaler can manage own products" on public.products
  for all using (wholesaler_id = auth.uid());

drop policy if exists "Others can read published products" on public.products;
drop policy if exists "Others can read products" on public.products;
create policy "Others can read published products" on public.products
  for select using (status = 'published');

-- Orders: user sees own orders; wholesaler sees orders containing their products
drop policy if exists "Users can read own orders" on public.orders;
create policy "Users can read own orders" on public.orders
  for select using (user_id = auth.uid());

drop policy if exists "Users can insert own orders" on public.orders;
create policy "Users can insert own orders" on public.orders
  for insert with check (user_id = auth.uid());

drop policy if exists "Admin can read all orders" on public.orders;
create policy "Admin can read all orders" on public.orders
  for select using (public.get_my_role() = 'admin');

drop policy if exists "Wholesaler can read orders with their products" on public.orders;
create policy "Wholesaler can read orders with their products" on public.orders
  for select using (
    exists (
      select 1 from public.order_items oi
      join public.products pr on pr.id = oi.product_id
      where oi.order_id = orders.id and pr.wholesaler_id = auth.uid()
    )
  );

drop policy if exists "Wholesaler can update order status" on public.orders;
create policy "Wholesaler can update order status" on public.orders
  for update using (
    exists (
      select 1 from public.order_items oi
      join public.products pr on pr.id = oi.product_id
      where oi.order_id = orders.id and pr.wholesaler_id = auth.uid()
    )
  );

-- Order items: read with order access; insert with order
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

drop policy if exists "Insert order items for own order" on public.order_items;
create policy "Insert order items for own order" on public.order_items
  for insert with check (
    exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  );

-- Seed admin user: run AFTER creating first user in Supabase Auth (Dashboard → Authentication → Add user)
-- Then set their role to admin, e.g.:
-- update public.profiles set role = 'admin' where email = 'admin@jewelshift.com';
