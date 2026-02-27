-- Inventory enhancements: archived status, product_images, stock_movements

-- ========== 1. PRODUCTS: allow 'archived' status ==========
alter table public.products drop constraint if exists products_status_check;
alter table public.products add constraint products_status_check check (status in ('draft', 'published', 'archived'));

-- ========== 2. PRODUCT_IMAGES (multiple images per product) ==========
create table if not exists public.product_images (
  id uuid primary key default uuid_generate_v4(),
  product_id uuid not null references public.products(id) on delete cascade,
  image_url text not null,
  sort_order int not null default 0,
  created_at timestamptz default now()
);

create index if not exists product_images_product_id on public.product_images (product_id, sort_order);

alter table public.product_images enable row level security;

drop policy if exists "Wholesaler can manage own product images" on public.product_images;
create policy "Wholesaler can manage own product images" on public.product_images
  for all using (
    exists (select 1 from public.products p where p.id = product_id and p.wholesaler_id = auth.uid())
  );

drop policy if exists "Anyone can read published product images" on public.product_images;
create policy "Anyone can read published product images" on public.product_images
  for select using (
    exists (select 1 from public.products p where p.id = product_id and p.status = 'published')
  );

-- ========== 3. STOCK_MOVEMENTS (track stock in/out) ==========
create table if not exists public.stock_movements (
  id uuid primary key default uuid_generate_v4(),
  product_id uuid not null references public.products(id) on delete cascade,
  quantity int not null,
  type text not null check (type in ('in', 'out', 'adjustment')),
  reason text,
  created_by uuid references auth.users(id),
  created_at timestamptz default now()
);

create index if not exists stock_movements_product_id on public.stock_movements (product_id, created_at desc);

alter table public.stock_movements enable row level security;

drop policy if exists "Wholesaler can manage own stock movements" on public.stock_movements;
create policy "Wholesaler can manage own stock movements" on public.stock_movements
  for all using (
    exists (select 1 from public.products p where p.id = product_id and p.wholesaler_id = auth.uid())
  );

drop policy if exists "Admin can read all stock movements" on public.stock_movements;
create policy "Admin can read all stock movements" on public.stock_movements
  for select using (public.get_my_role() = 'admin');
