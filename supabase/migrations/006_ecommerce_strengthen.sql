-- E-commerce strengthen: timestamps, addresses, order totals, payments, product SKU uniqueness, stock, indexes
-- Run after 005. Idempotent; all new columns nullable or with defaults so existing rows and app code keep working.

-- ========== 1. PROFILES: updated_at, last_login_at, avatar_url ==========
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'updated_at') then
    alter table public.profiles add column updated_at timestamptz default now();
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'last_login_at') then
    alter table public.profiles add column last_login_at timestamptz;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'avatar_url') then
    alter table public.profiles add column avatar_url text;
  end if;
end $$;

create or replace function public.profiles_updated_at()
returns trigger as $$ begin new.updated_at = now(); return new; end;
$$ language plpgsql;
drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.profiles_updated_at();

-- ========== 2. PRODUCTS: updated_at, stock, unique (wholesaler_id, sku) ==========
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'updated_at') then
    alter table public.products add column updated_at timestamptz default now();
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'stock_quantity') then
    alter table public.products add column stock_quantity int check (stock_quantity is null or stock_quantity >= 0);
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'products' and column_name = 'low_stock_threshold') then
    alter table public.products add column low_stock_threshold int check (low_stock_threshold is null or low_stock_threshold >= 0);
  end if;
end $$;

create or replace function public.products_updated_at()
returns trigger as $$ begin new.updated_at = now(); return new; end;
$$ language plpgsql;
drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products for each row execute function public.products_updated_at();

-- Unique SKU per wholesaler (create unique index only if no duplicate exists)
do $$
begin
  if not exists (
    select 1 from pg_indexes where schemaname = 'public' and tablename = 'products' and indexname = 'products_wholesaler_id_sku_key'
  ) then
    create unique index products_wholesaler_id_sku_key on public.products (wholesaler_id, sku);
  end if;
exception when unique_violation then
  null; -- skip if duplicates exist; fix data first then re-run
end $$;

-- ========== 3. ORDERS: extended columns (totals, address snapshots, payment, cancellation) ==========
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'updated_at') then
    alter table public.orders add column updated_at timestamptz default now();
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'subtotal') then
    alter table public.orders add column subtotal numeric check (subtotal is null or subtotal >= 0);
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'tax_amount') then
    alter table public.orders add column tax_amount numeric default 0 check (tax_amount >= 0);
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'discount_amount') then
    alter table public.orders add column discount_amount numeric default 0 check (discount_amount >= 0);
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'shipping_amount') then
    alter table public.orders add column shipping_amount numeric default 0 check (shipping_amount >= 0);
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'total_amount') then
    alter table public.orders add column total_amount numeric check (total_amount is null or total_amount >= 0);
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'currency') then
    alter table public.orders add column currency text default 'INR';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'shipping_address') then
    alter table public.orders add column shipping_address jsonb;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'billing_address') then
    alter table public.orders add column billing_address jsonb;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'payment_status') then
    alter table public.orders add column payment_status text default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'refunded'));
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'payment_method') then
    alter table public.orders add column payment_method text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'payment_reference') then
    alter table public.orders add column payment_reference text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'notes') then
    alter table public.orders add column notes text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'customer_notes') then
    alter table public.orders add column customer_notes text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'cancelled_at') then
    alter table public.orders add column cancelled_at timestamptz;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'orders' and column_name = 'cancel_reason') then
    alter table public.orders add column cancel_reason text;
  end if;
end $$;

-- Orders: allow cancelled and returned in status
do $$
declare r record;
begin
  for r in (
    select c.conname from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey) and not a.attisdropped
    where c.conrelid = 'public.orders'::regclass and c.contype = 'c' and a.attname = 'status'
  )
  loop
    execute 'alter table public.orders drop constraint if exists ' || quote_ident(r.conname);
  end loop;
  alter table public.orders add constraint orders_status_check check (status in ('new', 'accepted', 'in_production', 'shipped', 'delivered', 'cancelled', 'returned'));
exception when others then null;
end $$;

create or replace function public.orders_updated_at()
returns trigger as $$ begin new.updated_at = now(); return new; end;
$$ language plpgsql;
drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders for each row execute function public.orders_updated_at();

-- ========== 4. ORDER_ITEMS: updated_at, product snapshots ==========
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'order_items' and column_name = 'updated_at') then
    alter table public.order_items add column updated_at timestamptz default now();
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'order_items' and column_name = 'product_name_snapshot') then
    alter table public.order_items add column product_name_snapshot text;
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'order_items' and column_name = 'product_sku_snapshot') then
    alter table public.order_items add column product_sku_snapshot text;
  end if;
end $$;

-- Trigger: fill product snapshots on insert from product
create or replace function public.order_items_fill_snapshot()
returns trigger as $$
declare p record;
begin
  if new.product_name_snapshot is null or new.product_sku_snapshot is null then
    select name, sku into p from public.products where id = new.product_id limit 1;
    if found then
      new.product_name_snapshot := coalesce(new.product_name_snapshot, p.name);
      new.product_sku_snapshot := coalesce(new.product_sku_snapshot, p.sku);
    end if;
  end if;
  return new;
end;
$$ language plpgsql security definer;
drop trigger if exists order_items_fill_snapshot on public.order_items;
create trigger order_items_fill_snapshot before insert on public.order_items for each row execute function public.order_items_fill_snapshot();

-- ========== 5. ADDRESSES table ==========
create table if not exists public.addresses (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('shipping', 'billing')),
  full_name text,
  phone text,
  line1 text not null,
  line2 text,
  city text,
  state text,
  pincode text,
  country text default 'India',
  is_default boolean not null default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.addresses enable row level security;
drop policy if exists "Users can manage own addresses" on public.addresses;
create policy "Users can manage own addresses" on public.addresses for all using (user_id = auth.uid());

create index if not exists addresses_user_id_type on public.addresses (user_id, type);

-- ========== 6. PAYMENTS table ==========
create table if not exists public.payments (
  id uuid primary key default uuid_generate_v4(),
  order_id uuid not null references public.orders(id) on delete cascade,
  amount numeric not null check (amount >= 0),
  currency text not null default 'INR',
  method text,
  status text not null default 'pending' check (status in ('pending', 'completed', 'failed', 'refunded')),
  gateway_reference text,
  paid_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.payments enable row level security;
drop policy if exists "Read payments for own order" on public.payments;
create policy "Read payments for own order" on public.payments for select using (
  exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  or public.get_my_role() = 'admin'
  or exists (
    select 1 from public.order_items oi
    join public.products pr on pr.id = oi.product_id
    where oi.order_id = payments.order_id and pr.wholesaler_id = auth.uid()
  )
);
drop policy if exists "Insert payments for own order" on public.payments;
create policy "Insert payments for own order" on public.payments for insert with check (
  exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
);
drop policy if exists "Update payments for own order" on public.payments;
create policy "Update payments for own order" on public.payments for update using (
  exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid())
  or public.get_my_role() = 'admin'
  or exists (
    select 1 from public.order_items oi
    join public.products pr on pr.id = oi.product_id
    where oi.order_id = payments.order_id and pr.wholesaler_id = auth.uid()
  )
);

create index if not exists payments_order_id on public.payments (order_id);

-- ========== 7. GOLD_RATE_HISTORY (audit) ==========
create table if not exists public.gold_rate_history (
  id uuid primary key default uuid_generate_v4(),
  rate_per_gm numeric not null check (rate_per_gm >= 0),
  effective_from timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  created_at timestamptz default now()
);

alter table public.gold_rate_history enable row level security;
drop policy if exists "Authenticated can read gold rate history" on public.gold_rate_history;
create policy "Authenticated can read gold rate history" on public.gold_rate_history for select to authenticated using (true);
drop policy if exists "Admin can insert gold rate history" on public.gold_rate_history;
create policy "Admin can insert gold rate history" on public.gold_rate_history for insert with check (public.get_my_role() = 'admin');

-- Trigger: append to history when gold_rate is updated
create or replace function public.gold_rate_audit()
returns trigger as $$
begin
  insert into public.gold_rate_history (rate_per_gm, updated_by)
  values (new.rate_per_gm, new.updated_by);
  return new;
end;
$$ language plpgsql security definer;
drop trigger if exists gold_rate_audit on public.gold_rate;
create trigger gold_rate_audit after insert or update of rate_per_gm on public.gold_rate for each row execute function public.gold_rate_audit();

-- ========== 8. INDEXES for performance ==========
create index if not exists orders_user_id_created_at on public.orders (user_id, created_at desc);
create index if not exists orders_status on public.orders (status);
create index if not exists orders_payment_status on public.orders (payment_status);
create index if not exists order_items_order_id on public.order_items (order_id);
create index if not exists order_items_product_id on public.order_items (product_id);
create index if not exists products_wholesaler_id_status on public.products (wholesaler_id, status);
create index if not exists products_status_category on public.products (status, category) where status = 'published';

-- ========== 9. Backfill updated_at for existing rows (one-time) ==========
update public.profiles set updated_at = created_at where updated_at is null;
update public.products set updated_at = created_at where updated_at is null;
update public.orders set updated_at = created_at where updated_at is null;
