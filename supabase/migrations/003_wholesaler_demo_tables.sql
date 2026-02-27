-- Wholesaler demo: profile extras, invoice_number, clients, pricing rules, offers, settlements
-- Run in Supabase SQL Editor (or via Management API). Idempotent.

-- 1. Profile: business fields
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'phone') then
    alter table public.profiles add column phone text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'company') then
    alter table public.profiles add column company text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'city') then
    alter table public.profiles add column city text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'gst_number') then
    alter table public.profiles add column gst_number text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'pan_number') then
    alter table public.profiles add column pan_number text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'business_address') then
    alter table public.profiles add column business_address text;
  end if;
end $$;

-- 2. Orders: invoice number
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'invoice_number') then
    alter table public.orders add column invoice_number text;
  end if;
end $$;

-- 3. Wholesaler clients (retailers linked to this wholesaler)
create table if not exists public.wholesaler_clients (
  id uuid primary key default uuid_generate_v4(),
  wholesaler_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null,
  email text not null,
  phone text,
  city text,
  tier text not null default 'Silver' check (tier in ('Silver', 'Gold', 'Platinum')),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz default now(),
  unique(wholesaler_id, email)
);

-- 4. Wholesaler pricing rules (margin % and making charge per category)
create table if not exists public.wholesaler_pricing_rules (
  id uuid primary key default uuid_generate_v4(),
  wholesaler_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('Rings', 'Necklaces', 'Bangles', 'Earrings', 'Pendants', 'Chains', 'Other')),
  margin_pct numeric not null default 10 check (margin_pct >= 0 and margin_pct <= 100),
  making_charge numeric not null default 0 check (making_charge >= 0),
  created_at timestamptz default now(),
  unique(wholesaler_id, category)
);

-- 5. Offers
create table if not exists public.offers (
  id uuid primary key default uuid_generate_v4(),
  wholesaler_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('percentage', 'flat', 'waiver')),
  value numeric not null check (value >= 0),
  category text not null default 'All' check (category in ('All', 'Rings', 'Necklaces', 'Bangles', 'Earrings', 'Pendants', 'Chains')),
  min_order numeric not null default 0 check (min_order >= 0),
  start_date date not null,
  end_date date not null,
  status text not null default 'active' check (status in ('active', 'expired')),
  used_count int not null default 0,
  created_at timestamptz default now(),
  check (end_date >= start_date)
);

-- 6. Settlements (payment tracking per order / batch)
create table if not exists public.settlements (
  id uuid primary key default uuid_generate_v4(),
  wholesaler_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  client_name text,
  amount numeric not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'overdue')),
  method text,
  ref_number text,
  due_date date,
  paid_at timestamptz,
  created_at timestamptz default now()
);

-- RLS
alter table public.wholesaler_clients enable row level security;
alter table public.wholesaler_pricing_rules enable row level security;
alter table public.offers enable row level security;
alter table public.settlements enable row level security;

drop policy if exists "Wholesaler clients own" on public.wholesaler_clients;
create policy "Wholesaler clients own" on public.wholesaler_clients for all using (wholesaler_id = auth.uid());

drop policy if exists "Wholesaler pricing own" on public.wholesaler_pricing_rules;
create policy "Wholesaler pricing own" on public.wholesaler_pricing_rules for all using (wholesaler_id = auth.uid());

drop policy if exists "Wholesaler offers own" on public.offers;
create policy "Wholesaler offers own" on public.offers for all using (wholesaler_id = auth.uid());

drop policy if exists "Wholesaler settlements own" on public.settlements;
create policy "Wholesaler settlements own" on public.settlements for all using (wholesaler_id = auth.uid());

-- Trigger: set invoice_number when order is accepted (first time)
create or replace function public.set_invoice_number_on_accept()
returns trigger as $$
begin
  if new.status = 'accepted' and (old.status is null or old.status != 'accepted') and new.invoice_number is null then
    new.invoice_number := 'INV-' || upper(replace(left(new.id::text, 8), '-', ''));
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists set_invoice_number_on_accept on public.orders;
create trigger set_invoice_number_on_accept
  before update on public.orders
  for each row execute function public.set_invoice_number_on_accept();
