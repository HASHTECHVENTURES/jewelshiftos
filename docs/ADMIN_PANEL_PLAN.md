# JewelShift Admin Panel — Plan (Amazon / Flipkart style)

This document outlines what the admin panel should contain: what exists today and what to add for a full platform-control experience.

---

## Current state (already in admin)

| Section      | What exists                          |
|-------------|---------------------------------------|
| **Gold rate** | Update gold rate (GoldRateForm)     |
| **Users**     | List users (UsersList)              |
| **Orders**    | List orders (OrdersList)            |
| **Auth**      | Login, admin-only access, sign out  |

---

## Recommended admin sections (priority order)

### 1. **Dashboard (overview)**

**Purpose:** Single screen with key numbers and recent activity.

| Item | Description | Data source |
|------|-------------|-------------|
| Summary cards | Total users, total orders (today / this week / this month), total GMV/revenue (optional) | `profiles`, `orders` (count, sum total_amount) |
| Recent orders | Last 10–20 orders with status, buyer, total, date | `orders` + `profiles` (buyer name/company) |
| Low stock alerts | Products where `stock_quantity <= low_stock_threshold` (if used) | `products` |
| Gold rate | Current rate + last updated | `gold_rate` |
| Quick links | Jump to Orders, Users, Gold rate, Reports | — |

**Add:** New Dashboard tab or replace first view with this overview; keep Gold / Users / Orders as separate tabs or sidebar.

---

### 2. **User management**

**Purpose:** See and manage all platform users (wholesalers, retailers, customers, admins).

| Item | Description | Data source |
|------|-------------|-------------|
| List with filters | By role (admin, wholesaler, retailer, customer), search by email/name/company, date range | `profiles` |
| Columns | Email, name, company, role, phone, city, created_at, last_login_at (if present) | `profiles` |
| User detail (optional) | Click row → view full profile, list of orders placed, edit role | `profiles`, `orders` |
| Change role | Dropdown to set role (e.g. retailer → wholesaler) for support/onboarding | `profiles` (update) |
| Suspend / activate (optional) | If you add `is_active` or rely on Supabase Auth disable; show status in list | `profiles` or Auth |

**Current:** Users list exists; extend with filters, role change, and optional detail view.

---

### 3. **Order management**

**Purpose:** See all orders (B2B and retail), status, and payments in one place.

| Item | Description | Data source |
|------|-------------|-------------|
| List with filters | By status (new, accepted, shipped, delivered, cancelled, returned), payment_status, date range, buyer email/name | `orders`, `profiles` |
| Columns | Order id, date, buyer (name/company), role_at_order (retailer/customer), total_amount, status, payment_status | `orders`, `profiles` |
| Order detail | Click → full order: items (product_name_snapshot, SKU, qty, price), shipping/billing snapshot, payment, timeline | `orders`, `order_items`, `retail_order_items` (if customer order), `payments` |
| Update status | Allow admin to set status (e.g. accepted → shipped) and add ETA / notes | `orders` (update) |
| Cancellations / returns | Filter and view cancelled/returned; show cancel_reason, cancelled_at | `orders` |

**Current:** Orders list exists; extend with filters, detail view, and status updates.

---

### 4. **Gold rate & history**

**Purpose:** Single place to set rate and see who changed it and when.

| Item | Description | Data source |
|------|-------------|-------------|
| Set current rate | Form to update gold rate (already there) | `gold_rate` |
| History table | List past rates: rate_per_gm, effective_from, updated_by, created_at | `gold_rate_history` (if migration exists) |
| Optional | “Effective from” date for future-dated rate changes | `gold_rate_history` |

**Current:** Gold rate form exists; add history table if `gold_rate_history` exists in DB.

---

### 5. **Products & catalog (platform view)**

**Purpose:** Admin view of all products across wholesalers (no editing; optional approval).

| Item | Description | Data source |
|------|-------------|-------------|
| List all products | By wholesaler, category, status (draft/published), low stock | `products`, `profiles` (wholesaler name/company) |
| Columns | SKU, name, wholesaler (company), category, status, stock, created_at | `products`, `profiles` |
| Optional moderation | “Approve” / “Reject” if you add an admin_approved or similar flag later | Future schema |
| Optional bulk export | CSV of products for reporting | `products` |

**Add:** New “Products” tab; read-only for now, unless you add approval workflow later.

---

### 6. **Wholesalers & retailers (business accounts)**

**Purpose:** Segment view of B2B users and their activity.

| Item | Description | Data source |
|------|-------------|-------------|
| Wholesalers list | Company, contact name, email, product count, order count (orders containing their products), total sales (optional) | `profiles`, `products`, `order_items` + `orders` |
| Retailers list | Store name (company), contact, email, order count, total order value | `profiles`, `orders` (user_id = retailer) |
| Optional | Top N by orders or revenue; simple stats per account | Aggregations on `orders`, `order_items` |

**Add:** “Wholesalers” and “Retailers” tabs or one “Business accounts” tab with sub-tabs.

---

### 7. **Reports & analytics**

**Purpose:** Amazon/Flipkart-style high-level reports.

| Item | Description | Data source |
|------|-------------|-------------|
| Sales summary | Orders and GMV by day / week / month; optional chart | `orders` (created_at, total_amount) |
| By role | Orders/revenue from retailers vs customers (role_at_order) | `orders` |
| By wholesaler | Orders/revenue per wholesaler (via order_items → products.wholesaler_id) | `orders`, `order_items`, `products` |
| Export | CSV/Excel of orders or users for date range | `orders`, `profiles` |

**Add:** “Reports” tab with date range, summary cards, simple table; optional chart library later.

---

### 8. **Payments & settlements (overview)**

**Purpose:** See payment status and optional settlement state.

| Item | Description | Data source |
|------|-------------|-------------|
| Payment status | Orders with payment_status (pending, paid, failed, refunded); filter by status | `orders` |
| Payments list | All rows in `payments`: order_id, amount, method, status, paid_at | `payments`, `orders` |
| Optional | Link to wholesaler settlements (read-only view of settlements table) if admin should see it | `settlements` |

**Add:** “Payments” tab: orders by payment_status + table of `payments`; optional “Settlements” read-only.

---

### 9. **Settings & config (optional)**

**Purpose:** Platform-wide settings.

| Item | Description |
|------|-------------|
| Platform name / logo | If stored in DB or env; otherwise skip. |
| Feature flags | Enable/disable features per role or globally (only if you add a config table). |
| Notifications | Turn on/off low-stock or order alerts for admin (future). |

**Add:** Only if you introduce a `settings` or `config` table; otherwise skip for now.

---

### 10. **Audit / security (optional)**

**Purpose:** Who did what and when.

| Item | Description |
|------|-------------|
| Gold rate changes | Already covered by gold_rate_history + updated_by. |
| Role changes | Log when admin changes a user’s role (needs audit table or use Supabase logs). |
| Login history | If you add last_login_at or an auth log table. |

**Add:** Later; start with gold_rate_history and role-change in User management.

---

## Suggested implementation order

1. **Dashboard** — Summary cards + recent orders + gold rate snippet (reuse existing components).
2. **Users** — Filters (role, search) + change role.
3. **Orders** — Filters (status, payment, date) + order detail + status update.
4. **Gold rate** — Add history table below the form (if `gold_rate_history` exists).
5. **Products** — Read-only list with wholesaler and filters.
6. **Wholesalers / Retailers** — Two lists with basic counts and totals.
7. **Reports** — Sales summary by period + optional export.
8. **Payments** — Orders by payment_status + payments table.

---

## UI structure (Amazon/Flipkart style)

- **Sidebar (or top nav):** Dashboard, Users, Orders, Products, Wholesalers, Retailers, Gold rate, Reports, Payments.
- **Dashboard:** First page after login; cards + recent activity.
- **List pages:** Table with filters, search, sort; row click → detail (orders, users).
- **Detail pages:** Order detail, User detail (optional); actions (e.g. update status, change role).
- **Consistent layout:** Header (JewelShift Admin, user email, sign out); sidebar or tabs; main content area.

---

## Summary table

| Section           | Exists | Add / extend |
|------------------|--------|--------------|
| Dashboard        | Partial (tabs only) | Summary cards, recent orders, low stock, quick links |
| Users            | Yes    | Filters, role change, optional detail |
| Orders           | Yes    | Filters, detail view, status update |
| Gold rate        | Yes    | History table |
| Products         | No     | Read-only list, filters |
| Wholesalers      | No     | List with stats |
| Retailers        | No     | List with stats |
| Reports          | No     | Sales summary, date range, export |
| Payments         | No     | Orders by payment_status, payments table |
| Settings / Audit | No     | Optional later |

This plan aligns with your existing schema (`profiles`, `orders`, `order_items`, `products`, `payments`, `gold_rate`, etc.) and keeps the admin panel focused and scalable in an Amazon/Flipkart style.
