-- Retailer → Customer app: retail_products, orders.retailer_id, retail_order_items, gold savings
-- Run after 008. Idempotent.

-- ========== 1. RETAIL_PRODUCTS (retailer's catalog for customer app) ==========
create table if not exists public.retail_products (
  id uuid primary key default uuid_generate_v4(),
  retailer_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  category text not null check (category in ('Ring', 'Earrings', 'Necklace', 'Bracelet', 'Pendant', 'Bangle', 'Chain', 'Other')),
  karat text not null check (karat in ('18K', '22K', '24K')),
  net_weight_gm numeric check (net_weight_gm is null or net_weight_gm > 0),
  price numeric check (price is null or price >= 0),
  stones text,
  making_charge numeric not null default 0 check (making_charge >= 0),
  image_url text,
  status text not null default 'draft' check (status in ('draft', 'published')),
  availability text not null default 'ready_stock' check (availability in ('ready_stock', 'on_demand')),
  lead_days int check (lead_days is null or lead_days >= 0),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists retail_products_retailer_id_status on public.retail_products (retailer_id, status);

alter table public.retail_products enable row level security;
drop policy if exists "Retailer can manage own retail products" on public.retail_products;
create policy "Retailer can manage own retail products" on public.retail_products for all using (retailer_id = auth.uid());
drop policy if exists "Anyone can read published retail products" on public.retail_products;
create policy "Anyone can read published retail products" on public.retail_products for select using (status = 'published');

create or replace function public.retail_products_updated_at()
returns trigger as $$ begin new.updated_at = now(); return new; end;
$$ language plpgsql;
drop trigger if exists retail_products_updated_at on public.retail_products;
create trigger retail_products_updated_at before update on public.retail_products for each row execute function public.retail_products_updated_at();

-- ========== 2. ORDERS: add retailer_id (for B2C orders) ==========
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'retailer_id') then
    alter table public.orders add column retailer_id uuid references auth.users(id) on delete set null;
  end if;
end $$;

-- ========== 3. RETAIL_ORDER_ITEMS (B2C line items) ==========
create table if not exists public.retail_order_items (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references public.orders(id) on delete cascade,
  retail_product_id uuid not null references public.retail_products(id) on delete restrict,
  product_name_snapshot text,
  quantity int not null check (quantity > 0),
  unit_price_at_order numeric not null check (unit_price_at_order >= 0),
  created_at timestamptz default now()
);

create index if not exists retail_order_items_order_id on public.retail_order_items (order_id);

alter table public.retail_order_items enable row level security;
drop policy if exists "Customer can read own retail order items" on public.retail_order_items;
create policy "Customer can read own retail order items" on public.retail_order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
);
drop policy if exists "Retailer can read retail order items for their store" on public.retail_order_items;
create policy "Retailer can read retail order items for their store" on public.retail_order_items for select using (
  exists (select 1 from public.orders o where o.id = order_id and o.retailer_id = auth.uid())
);
drop policy if exists "Customer can insert retail order items for own order" on public.retail_order_items;
create policy "Customer can insert retail order items for own order" on public.retail_order_items for insert with check (
  exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
);

-- Snapshot trigger for retail order items
create or replace function public.retail_order_items_fill_snapshot()
returns trigger as $$
declare p record;
begin
  if new.product_name_snapshot is null then
    select name into p from public.retail_products where id = new.retail_product_id limit 1;
    if found then new.product_name_snapshot := p.name; end if;
  end if;
  return new;
end;
$$ language plpgsql security definer;
drop trigger if exists retail_order_items_fill_snapshot on public.retail_order_items;
create trigger retail_order_items_fill_snapshot before insert on public.retail_order_items for each row execute function public.retail_order_items_fill_snapshot();

-- ========== 4. RLS: retailer can read/update orders where retailer_id = auth.uid() ==========
drop policy if exists "Retailer can read orders for their store" on public.orders;
create policy "Retailer can read orders for their store" on public.orders for select using (retailer_id = auth.uid());
drop policy if exists "Retailer can update orders for their store" on public.orders;
create policy "Retailer can update orders for their store" on public.orders for update using (retailer_id = auth.uid());

-- ========== 5. GOLD SAVINGS (retailer-managed, customer-facing) ==========
create table if not exists public.gold_savings_plans (
  id uuid primary key default uuid_generate_v4(),
  retailer_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  installment_amount numeric not null check (installment_amount > 0),
  duration_months int not null check (duration_months > 0),
  bonus_pct numeric check (bonus_pct is null or (bonus_pct >= 0 and bonus_pct <= 100)),
  is_active boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.gold_savings_plans enable row level security;
drop policy if exists "Retailer can manage own gold savings plans" on public.gold_savings_plans;
create policy "Retailer can manage own gold savings plans" on public.gold_savings_plans for all using (retailer_id = auth.uid());
drop policy if exists "Anyone can read active gold savings plans" on public.gold_savings_plans;
create policy "Anyone can read active gold savings plans" on public.gold_savings_plans for select using (is_active = true);

create table if not exists public.customer_gold_savings (
  id uuid primary key default uuid_generate_v4(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  retailer_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null references public.gold_savings_plans(id) on delete restrict,
  status text not null default 'active' check (status in ('active', 'completed', 'cancelled')),
  accumulated_gold_gm numeric not null default 0 check (accumulated_gold_gm >= 0),
  installments_paid int not null default 0 check (installments_paid >= 0),
  next_due_date date,
  start_date date not null default current_date,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(customer_id, retailer_id, plan_id)
);

create index if not exists customer_gold_savings_customer_retailer on public.customer_gold_savings (customer_id, retailer_id);

alter table public.customer_gold_savings enable row level security;
drop policy if exists "Customer can read own gold savings" on public.customer_gold_savings;
create policy "Customer can read own gold savings" on public.customer_gold_savings for select using (customer_id = auth.uid());
drop policy if exists "Retailer can read gold savings for their store" on public.customer_gold_savings;
create policy "Retailer can read gold savings for their store" on public.customer_gold_savings for select using (retailer_id = auth.uid());
drop policy if exists "Customer can insert own gold savings" on public.customer_gold_savings;
create policy "Customer can insert own gold savings" on public.customer_gold_savings for insert with check (customer_id = auth.uid());
drop policy if exists "Customer can update own gold savings" on public.customer_gold_savings;
create policy "Customer can update own gold savings" on public.customer_gold_savings for update using (customer_id = auth.uid());

create table if not exists public.gold_savings_transactions (
  id uuid primary key default uuid_generate_v4(),
  enrollment_id uuid not null references public.customer_gold_savings(id) on delete cascade,
  amount_paid numeric not null check (amount_paid >= 0),
  gold_credited_gm numeric not null check (gold_credited_gm >= 0),
  rate_per_gm numeric not null check (rate_per_gm >= 0),
  paid_at timestamptz not null default now(),
  created_at timestamptz default now()
);

create index if not exists gold_savings_transactions_enrollment on public.gold_savings_transactions (enrollment_id);

alter table public.gold_savings_transactions enable row level security;
drop policy if exists "Read transactions for own enrollment" on public.gold_savings_transactions;
create policy "Read transactions for own enrollment" on public.gold_savings_transactions for select using (
  exists (select 1 from public.customer_gold_savings c where c.id = enrollment_id and c.customer_id = auth.uid())
  or exists (select 1 from public.customer_gold_savings c where c.id = enrollment_id and c.retailer_id = auth.uid())
);
drop policy if exists "Retailer can insert gold savings transactions" on public.gold_savings_transactions;
create policy "Retailer can insert gold savings transactions" on public.gold_savings_transactions for insert with check (
  exists (select 1 from public.customer_gold_savings c where c.id = enrollment_id and c.retailer_id = auth.uid())
);

-- ========== 6. Customer app: read retailer profile for store name ==========
drop policy if exists "Authenticated can read retailer profiles for store name" on public.profiles;
create policy "Authenticated can read retailer profiles for store name" on public.profiles
  for select to authenticated using (role = 'retailer');
