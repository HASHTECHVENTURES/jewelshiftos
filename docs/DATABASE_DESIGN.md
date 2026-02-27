# JewelShift Database Design — E‑commerce Grade

This document describes how the Supabase database is structured for production-grade e-commerce (Amazon/Flipkart-style): strong constraints, audit trails, and clear ownership.

---

## 1. Principles

- **Every table**: `created_at` (and `updated_at` where rows change).
- **Money**: Store in one currency (e.g. INR) with `numeric`; keep `currency` for future.
- **Orders**: Immutable line items (snapshot product name/SKU at order time); totals stored on order.
- **Identity**: Profiles have `name` (contact) and `company` (business/store name) for both retailers and wholesalers.
- **Addresses**: Dedicated table + optional snapshot on order for shipping/billing.
- **Payments**: Separate `payments` table linked to orders; order has `payment_status` for quick filters.
- **Inventory**: Optional `stock_quantity` on products; reserve on order if needed later.
- **Indexes**: On foreign keys and common filters (user_id, status, created_at).
- **RLS**: Every table has RLS; policies follow role (admin, wholesaler, retailer, customer).

---

## 2. Core Tables

### 2.1 `profiles` (extends auth.users)

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid PK, FK auth.users | Same as auth user |
| email | text NOT NULL | Synced from auth |
| name | text | Contact person name |
| company | text | Business/store name |
| role | text NOT NULL | admin, wholesaler, retailer, customer |
| phone, city, gst_number, pan_number, business_address | text | Business details (wholesaler) |
| avatar_url | text | Profile image URL |
| last_login_at | timestamptz | Last login (optional) |
| created_at, updated_at | timestamptz | Audit |

- **Trigger**: New auth user → insert profile with role/name/company from `raw_user_meta_data`.

### 2.2 `addresses`

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid PK | |
| user_id | uuid FK auth.users | Owner |
| type | text | shipping \| billing |
| full_name | text | Recipient/payer name |
| phone | text | |
| line1, line2, city, state, pincode, country | text | Full address |
| is_default | boolean | Default for type |
| created_at, updated_at | timestamptz | |

- **RLS**: User can CRUD own addresses.
- **Usage**: Checkout picks address; order can store snapshot in `orders.shipping_address` / `billing_address` (jsonb).

### 2.3 `products`

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid PK | |
| wholesaler_id | uuid FK | Owner |
| sku | text NOT NULL | **Unique per wholesaler** (wholesaler_id, sku) |
| name, description | text | |
| category, karat | text | Enums |
| gross_weight_gm, net_weight_gm | numeric | > 0 |
| stones | text | |
| making_charge | numeric | ≥ 0 |
| image_url | text | |
| status | draft \| published | |
| stock_quantity | int | NULL = no tracking; ≥ 0 when set |
| low_stock_threshold | int | Alert when stock ≤ this |
| created_at, updated_at | timestamptz | |

- **Constraint**: UNIQUE(wholesaler_id, sku).
- **RLS**: Wholesaler CRUD own; others SELECT published only.

### 2.4 `orders`

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid PK | |
| user_id | uuid FK | Buyer (retailer/customer) |
| role_at_order | retailer \| customer | |
| status | text | new, accepted, in_production, shipped, delivered, **cancelled**, **returned** |
| subtotal | numeric | Sum of line amounts before tax/discount |
| tax_amount | numeric | Default 0 |
| discount_amount | numeric | Default 0 |
| shipping_amount | numeric | Default 0 |
| total_amount | numeric | Total to pay |
| currency | text | e.g. INR |
| shipping_address | jsonb | Snapshot at order time |
| billing_address | jsonb | Optional |
| payment_status | text | pending, paid, failed, refunded |
| payment_method | text | cod, upi, card, bank_transfer, etc. |
| payment_reference | text | Gateway/transaction id |
| invoice_number | text | Set when accepted |
| eta | date | Delivery ETA |
| notes | text | Internal (wholesaler) |
| customer_notes | text | From buyer at checkout |
| cancelled_at | timestamptz | When cancelled |
| cancel_reason | text | Optional |
| created_at, updated_at | timestamptz | |

- **Totals**: Stored for audit; can be derived from order_items but storing avoids recalculation and preserves history.

### 2.5 `order_items`

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid PK | |
| order_id | uuid FK orders | |
| product_id | uuid FK products | Current product (may be soft-deleted later) |
| product_name_snapshot | text | Name at order time |
| product_sku_snapshot | text | SKU at order time |
| quantity | int | > 0 |
| unit_price_at_order | numeric | |
| gold_rate_at_order | numeric | |
| created_at, updated_at | timestamptz | |

- **Snapshot columns**: So invoice/history stay correct if product is renamed or removed.

### 2.6 `payments`

| Column | Type | Purpose |
|--------|------|---------|
| id | uuid PK | |
| order_id | uuid FK orders | |
| amount | numeric NOT NULL | |
| currency | text | |
| method | text | upi, card, cod, etc. |
| status | text | pending, completed, failed, refunded |
| gateway_reference | text | External id |
| paid_at | timestamptz | |
| created_at, updated_at | timestamptz | |

- **RLS**: Visible to order owner and to wholesaler who owns the order’s products; admin all.

### 2.7 `gold_rate` and `gold_rate_history`

- **gold_rate**: Single row (or per-tenant later); admin updates; `updated_at`, `updated_by`.
- **gold_rate_history**: Optional table (rate_per_gm, effective_from, updated_by) for audit and historical reports.

### 2.8 Other tables (existing)

- **wholesaler_clients**, **wholesaler_pricing_rules**, **offers**, **settlements**: Wholesaler-scoped; RLS by wholesaler_id.

---

## 3. Indexes (performance)

- `profiles`: (email) if needed for lookups.
- `orders`: (user_id, created_at DESC), (status), (payment_status).
- `order_items`: (order_id), (product_id).
- `products`: (wholesaler_id, status), (status, category) for catalog.
- `addresses`: (user_id, type).
- `payments`: (order_id).

---

## 4. Constraints

- All monetary and quantity columns: `>= 0` (or `> 0` where zero invalid).
- Enums via CHECK (status, role, payment_status, etc.).
- UNIQUE(wholesaler_id, sku) on products.
- Foreign keys with appropriate ON DELETE (cascade for owned data, restrict/set null for orders/payments).

---

## 5. Triggers (existing + optional)

- **handle_new_user**: Create profile with role/name/company.
- **set_invoice_number_on_accept**: Set invoice_number when order status → accepted.
- **Order items insert**: Optionally set product_name_snapshot, product_sku_snapshot from product.
- **Gold rate update**: Append row to gold_rate_history.

---

## 6. Migration order

1. `schema.sql` (fresh) or `001_existing_db_update.sql`
2. `002_fix_profiles_rls_recursion.sql`
3. `003_wholesaler_demo_tables.sql`
4. `004_storage_product_images.sql`
5. `005_profiles_name_company_from_signup.sql`
6. **`006_ecommerce_strengthen.sql`** — timestamps, addresses, order totals, payments, product SKU uniqueness, stock, indexes, cancelled/returned status.
7. **`007_wholesaler_read_retailer_profiles.sql`** — RLS so wholesalers can read retailer/customer profiles for orders containing their products (fixes "Unknown" on Orders/Dashboard).

---

## 7. Retailer–Wholesaler connection verification

| Check | How it works |
|-------|----------------|
| Same backend | Both apps use same `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. |
| Retailer sees catalog | `products` RLS: "Others can read published products" → retailer can SELECT where status = 'published'. |
| Retailer places order | `orders` RLS: "Users can insert own orders" (user_id = auth.uid()); `order_items` RLS: "Insert order items for own order" (order belongs to user). |
| Wholesaler sees orders | `orders` RLS: "Wholesaler can read orders with their products" (exists order_items → products.wholesaler_id = auth.uid()). |
| Wholesaler updates status | `orders` RLS: "Wholesaler can update order status" (same condition). |
| Wholesaler sees retailer name | **Requires migration 007.** `profiles` RLS: "Wholesaler can read profiles of order customers" (profile id in user_id of orders that contain wholesaler’s products). Without 007, wholesaler only reads own profile → retailer shows as "Unknown". |
| Order items + products | Wholesaler reads `order_items` via "Read order items for own orders" (product’s wholesaler_id = auth.uid()); products joined so wholesaler sees product details. |

**Run migration 007** so wholesaler Orders, Dashboard, Reports, and Settlements show the correct retailer/store name and email.

---

## 8. Checklist (Amazon/Flipkart-style)

- [x] Unique product identity per seller (wholesaler_id + sku)
- [x] Order totals and currency stored
- [x] Payment status and payment records
- [x] Shipping/billing address storage (table + snapshot on order)
- [x] Order and line-item timestamps
- [x] Product name/SKU snapshot on order items
- [x] Order cancellation (status + cancelled_at, cancel_reason)
- [x] Indexes on hot paths
- [x] RLS on all tables
- [x] Gold rate audit (history table optional)
- [x] Stock quantity and low-stock threshold on products (optional use)
