# JewelShift Admin Panel — Final Plan

**Your control tower. One place to see everyone, every order, and every number.**

This is the definitive plan for the JewelShift admin panel: what we build, in what order, and the features that make it special.

---

## The Big Idea

When you log in as admin, you are **not** one wholesaler, one retailer, or one customer. You are the **owner of the marketplace**. So you get:

- **One dashboard** — How is the platform doing right now?
- **One list of everyone** — All wholesalers, retailers, customers (with search and filters).
- **One list of every order** — B2B and retail, with full detail and the power to update status.
- **One place for gold rate** — Set it, and see who changed it and when.
- **One place for products** — See everything every wholesaler is selling.
- **One place for money** — Payments and (optional) settlements.

No more “I only see my part.” You see the whole picture.

---

## How the Admin Will Feel

1. **Login** → You land on **Dashboard** (not a menu). Numbers and recent activity first.
2. **Sidebar** (or top nav) → Clear sections. You click once and you’re there.
3. **Lists** → Tables with search, filters, and sort. Click a row → detail (order, user).
4. **Actions** → Buttons that do one thing: “Change role”, “Mark shipped”, “Export”.
5. **Consistent layout** → Same header (JewelShift Admin, your email, Sign out), same sidebar, same style everywhere.

---

## Final Structure: What You Will See

```
┌─────────────────────────────────────────────────────────────────────────┐
│  JewelShift Admin          [ 🔍 Search... ]    you@email.com   Sign out  │
├──────────────┬──────────────────────────────────────────────────────────┤
│              │                                                            │
│  Dashboard   │   ← Content area: dashboard, list, or detail page         │
│  Orders      │                                                            │
│  Users       │                                                            │
│  Wholesalers │                                                            │
│  Retailers   │                                                            │
│  Products    │                                                            │
│  Gold rate   │                                                            │
│  Payments    │                                                            │
│  Reports     │                                                            │
│              │                                                            │
└──────────────┴──────────────────────────────────────────────────────────┘
```

| Section | What you get |
|--------|----------------|
| **Dashboard** | Summary cards (users, orders, revenue), “Today’s pulse”, recent orders, low-stock alerts, current gold rate, quick links. |
| **Orders** | All orders. Filters (status, payment, date, buyer). Row → full detail (items, address, payment). Update status. Quick actions (e.g. Mark shipped). |
| **Users** | All users. Filters (role, search by email/name/company). Change role. Row → user detail + their orders. |
| **Wholesalers** | List of wholesalers: company, contact, product count, order count. Optional: total sales. |
| **Retailers** | List of retailers: store name, contact, order count. Optional: total order value. |
| **Products** | All products from all wholesalers. Filters (wholesaler, category, status). Read-only; optional approval later. |
| **Gold rate** | Set current rate. Table of history (who changed it, when). |
| **Payments** | Orders by payment status. Table of payment records. Optional: settlements view. |
| **Reports** | Sales by period (day/week/month). By role (retailer vs customer). By wholesaler. Export to CSV/Excel. |

---

## Build in Three Phases

So we don’t do everything at once — we launch, then grow, then scale.

### Phase 1 — Launch (must-have for go-live)

| # | Item | Description |
|---|------|-------------|
| 1 | **Dashboard** | Summary cards (total users, orders this week/month, revenue). Recent 15 orders. Current gold rate. Links to Orders, Users, Gold rate. |
| 2 | **Orders** | Full list with filters (status, payment, date). Order detail (items, address, payment). Update status (e.g. new → accepted → shipped → delivered). |
| 3 | **Users** | Full list with filters (role, search). Change role (dropdown). Optional: user detail with their orders. |
| 4 | **Gold rate** | Existing form + history table (past rates, updated_by, date). |
| 5 | **Layout** | Sidebar (or top nav), header with email + sign out, consistent look. |

**Outcome:** You can run the platform: see everyone, see every order, fix roles, set gold rate, and track what changed.

---

### Phase 2 — Grow (right after launch)

| # | Item | Description |
|---|------|-------------|
| 6 | **Wholesalers** | Dedicated list: company, contact, product count, order count. |
| 7 | **Retailers** | Dedicated list: store name, contact, order count. |
| 8 | **Products** | Read-only list of all products; filters by wholesaler, category, status. |
| 9 | **Payments** | Orders filtered by payment status. Payments table (order, amount, method, status, date). |
| 10 | **Reports** | Sales summary (orders + revenue by week/month). Export orders or users to CSV for selected date range. |

**Outcome:** You know who your key partners are, what’s on the catalog, how money is moving, and you can export data.

---

### Phase 3 — Scale (when the platform is busy)

| # | Item | Description |
|---|------|-------------|
| 11 | **Advanced reports** | By wholesaler (who’s selling most). By role (retailer vs customer). Charts (e.g. orders over time). |
| 12 | **Settlements** | Read-only view of settlements (if you use them) so admin can see wholesaler payouts. |
| 13 | **Activity log** | Last N admin actions: “Gold rate updated by X”, “Order #123 status changed to Shipped by Y”. Transparency and audit. |
| 14 | **Optional moderation** | If you add an “approval” step: approve/reject products or new wholesaler/retailer accounts from admin. |

**Outcome:** You scale with data, clarity on payouts, and a clear audit trail.

---

## Surprise Features (what makes it special)

These are the features that go beyond “just a list” and make the admin panel a real control tower.

---

### 1. Global search (one search bar)

- **Where:** Top of the header, always visible.
- **What:** You type an **email**, **order ID**, or **company/store name**.
- **Result:** You jump straight to the right place:
  - If it matches a user → open that user (or show in Users with that user highlighted).
  - If it matches an order ID → open that order (or show in Orders with that order highlighted).
  - If it matches a company name → filter Wholesalers or Retailers list to that name.

**Why it’s a surprise:** No more “which section was that in?” — one search, one result.

---

### 2. Quick actions on orders (no need to open)

- **Where:** In the Orders list, each row has small actions.
- **What:** Buttons like **Mark shipped** or **Mark delivered** right from the list.
- **Result:** Status updates without opening the order. Optional: add a tracking number in a small popover.

**Why it’s a surprise:** Saves time when you’re clearing a queue of orders.

---

### 3. Today’s pulse (on the dashboard)

- **Where:** Top of the Dashboard.
- **What:** One line: **“Today: X new orders, Y new users, Z pending payments.”**
- **Result:** In 5 seconds you know if it’s a busy day and what needs attention.

**Why it’s a surprise:** Every login starts with “what’s happening today?” — no clicking around.

---

### 4. One-click export (from any list)

- **Where:** On Orders, Users, Products, Wholesalers, Retailers, Reports.
- **What:** A button: **“Export (CSV)”** or **“Export (Excel)”**.
- **Result:** The **current list** (with current filters and sort) downloads. No separate “Reports” form needed for basic exports.

**Why it’s a surprise:** You can share a list with your team or accountant in one click.

---

### 5. Activity log (who did what)

- **Where:** Dashboard (widget) or a small “Activity” section in the sidebar.
- **What:** Last 10–20 admin actions, e.g.:
  - “Gold rate updated to ₹6,200 by admin@jewelshift.com”
  - “Order #ORD-101 status set to Shipped by admin@jewelshift.com”
  - “User retailer@example.com role changed to wholesaler by admin@jewelshift.com”
- **Result:** Transparency and a simple audit trail.

**Why it’s a surprise:** You can always answer “who changed what?” without digging through logs.

---

## One-Page Summary (at a glance)

| You want to… | You go to… |
|--------------|------------|
| See how the platform is doing | **Dashboard** |
| Find or update an order | **Orders** (or Global search) |
| Find or change a user’s role | **Users** (or Global search) |
| See who your wholesalers are | **Wholesalers** |
| See who your retailers are | **Retailers** |
| See everything listed for sale | **Products** |
| Set or audit the gold rate | **Gold rate** |
| See what’s paid / pending / refunded | **Payments** |
| See sales numbers or export data | **Reports** |
| Search by email, order ID, or company | **Global search** (header) |

---

## Technical alignment

- **Auth:** Admin-only (existing).
- **Data:** All from current schema: `profiles`, `orders`, `order_items`, `retail_order_items`, `products`, `payments`, `gold_rate`, `gold_rate_history`, etc. No new tables required for Phase 1–2; Phase 3 may add an optional `admin_activity_log` if you want a dedicated audit table.
- **UI:** Same stack as today (React, existing admin app). Sidebar + pages; lists + detail views; buttons for actions and export.

---

## Final word

The admin panel is your **single place** to see every **wholesaler**, every **retailer**, every **customer**, and every **order**. You get **lists**, **filters**, **detail views**, and **actions** — plus **global search**, **quick actions**, **Today’s pulse**, **one-click export**, and **activity log** so it doesn’t just work — it feels like a real control tower.

**Phase 1** gets you live. **Phase 2** makes you confident. **Phase 3** makes you scalable. And the five surprise features make it special.

This is the final plan. Ready to build when you are.
