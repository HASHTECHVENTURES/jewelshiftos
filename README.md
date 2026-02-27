# JewelShift

B2B jewelry marketplace: Admin, Wholesaler, Retailer, and Customer apps sharing one Supabase backend.

## Setup

1. **Supabase**
   - Create a project at [supabase.com](https://supabase.com).
   - **First-time setup:** In SQL Editor, run `supabase/schema.sql`.
   - **If you get "relation already exists":** Run `supabase/migrations/001_existing_db_update.sql` instead.
   - **Wholesaler demo (Clients, Pricing, Offers, Settlements, invoice):** Run `supabase/migrations/003_wholesaler_demo_tables.sql` in SQL Editor, or set `SUPABASE_ACCESS_TOKEN` in `.env` and run `npm run db:migrate-demo`.
   - **Retailer/Wholesaler names:** Run `supabase/migrations/005_profiles_name_company_from_signup.sql` so signup captures business/store name and contact name in `profiles`.
   - **E-commerce strengthen (recommended):** Run `supabase/migrations/006_ecommerce_strengthen.sql` for production-grade schema: timestamps, addresses, order totals/payment fields, product SKU uniqueness, stock, payments table, gold rate history, and indexes. See `docs/DATABASE_DESIGN.md`.
   - **Wholesaler–retailer connection:** Run `supabase/migrations/007_wholesaler_read_retailer_profiles.sql` so wholesalers can read retailer profiles. Then run `supabase/migrations/008_fix_profiles_rls_500.sql` (fixes 500 on login when querying profiles).
   - **Customer app (retailer storefront):** Run `supabase/migrations/009_retail_customer_and_gold_savings.sql` to add `retail_products`, `retail_order_items`, `orders.retailer_id`, and gold savings tables.
   - **Admin full access:** Run `supabase/migrations/010_admin_full_access.sql` so admin can update order status and read retail_products, retail_order_items, and settlements.
   - **Admin activity log:** Run `supabase/migrations/011_admin_activity_log.sql` for audit trail (who changed order status, user role, gold rate).
   - In Authentication → Users, create an admin user (e.g. admin@jewelshift.com), then in SQL: `update public.profiles set role = 'admin' where email = 'admin@jewelshift.com';`

2. **Env**
   - Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (or use the existing `.env` if you already added keys).

3. **Install and run**
   ```bash
   npm install
   npm run admin
   ```
   Admin app: http://localhost:5173

## Apps

| App | Port | Command | Description |
|-----|------|---------|-------------|
| **Admin** | 5173 | `npm run admin` | Full admin panel: Dashboard (with alerts/to-review), Analytics (charts, time trends, by category/product/wholesaler/retailer), Orders (date range, bulk Mark shipped, export selected), Users, Wholesalers, Retailers, Products, Gold rate + history, Payments (date range), Settlements, Reports (custom date range), Activity log, global search with dropdown. |
| **Wholesaler** | 5174 | `npm run wholesaler` | Add products, view orders, update status |
| **Retailer** | 5175 | `npm run retailer` | Catalog, cart, place order (retailers identified by store name) |
| **Customer** | 5178 | `npm run customer` | Customer app for a retailer's store: catalog (retail products), cart, checkout, orders, gold savings, account. Set `VITE_RETAILER_ID` in `.env` to the retailer's user UUID. |

### Running all three business apps (avoid port confusion)

To avoid seeing the wrong login (e.g. "Wholesaler/Retailer" on the Customer port):

1. **Stop all dev servers** (Ctrl+C in each terminal).
2. **Start in this order** so each app gets its correct port:
   - Terminal 1: `npm run wholesaler` → **5174** (business login: Wholesaler or Retailer)
   - Terminal 2: `npm run retailer` → **5175** (retailer portal)
   - Terminal 3: `npm run customer` → **5178** (customer portal only)
3. In **development**, each login page shows a small label in the top-left: **"Wholesaler app · 5174"**, **"Retailer app · 5175"**, or **"Customer app · 5178"**. Use this to confirm you’re on the right app. The Customer page also has a green **Customer** badge in the top-right.

If you see "I am a Wholesaler / Retailer" on 5178, the wrong app is bound to that port (e.g. Wholesaler was started when 5174 was in use). Restart in the order above.

### How Retailer and Wholesaler connect

- All apps use the **same Supabase project** (same `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in each app’s `.env` or root `.env`).
- **Retailer app:** Logs in with role `retailer`, sees published **products** from all wholesalers, adds to cart, and places **orders** (inserts into `orders` + `order_items`). Retailer profile stores **store name** (`company`) and optional contact **name**.
- **Wholesaler app:** Logs in with role `wholesaler`, manages **products** (own only), sees **orders** that contain their products (via `order_items` → `products.wholesaler_id`), and sees the **retailer** for each order (from `profiles`: company/store name, name, email).
- **Profiles:** `profiles.name` = contact person, `profiles.company` = business/store name; both are set at signup (and by trigger from auth metadata) and editable in Settings (wholesaler) or Account (retailer if you add it).
- **RLS:** Retailers can only read their own profile; wholesalers can read their own profile **and** the profiles of users who placed orders containing the wholesaler’s products (migration 007). Admin can read all profiles.

### Creating test users

- **Wholesaler app:** Use **Create Account** on the login screen to register; the app signs you up with role `wholesaler` automatically.
- Or create users in Supabase Auth (Dashboard → Authentication → Add user), then set role in SQL:
  1. **Admin**: `update public.profiles set role = 'admin' where email = 'admin@jewelshift.com';`
  2. **Wholesaler**: `update public.profiles set role = 'wholesaler' where email = '…';`
  3. **Retailer**: sign up via Retail app (Create Account) or set in SQL: `update public.profiles set role = 'retailer' where email = '…';`
  4. **Customer**: sign up via Customer app (Create Account) or set in SQL: `update public.profiles set role = 'customer' where email = '…';`

### Customer app and retailer storefront

- The **Customer app** shows one **retailer's** catalog (`retail_products`), cart, checkout, orders, and gold savings.
- In `.env` set **`VITE_RETAILER_ID`** to the retailer's user UUID (from `auth.users` or `profiles` where role = 'retailer'). The customer app will load that retailer's products and store name.
- **Retailers** add products for their store in the **Retail app** (you’ll add a “My store products” section that writes to `retail_products`). Those products then appear in the Customer app when `VITE_RETAILER_ID` points to that retailer.

## Security

- Use only the **anon** key in frontend apps. Never put the **service_role** key in client code.
- `.env` is gitignored; do not commit real keys.
