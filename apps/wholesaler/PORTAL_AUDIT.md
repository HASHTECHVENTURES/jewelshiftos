# Wholesaler Portal – Audit (Blunt)

## 1. NOT USED / USELESS

| Where | What | Issue |
|-------|------|--------|
| **Dashboard** | Bell (notification) icon | No click action, no dropdown, no notifications. Purely decorative. |
| **Dashboard** | Revenue stat subtitle | Says "This month" but the value is **all-time** revenue (no month filter). Misleading. |
| **Pricing** | "Auto-Sync" toggle | Toggle exists but **no logic uses it**. Gold rate is always loaded from DB. Dead UI. |
| **Reports** | "Export" button | **No onClick handler.** Button does nothing. |
| **Settings → Notifications** | Entire tab | Static list of 4 items; no toggles, no save. "Preferences sync with your account" does nothing. No DB table or API for notification prefs. Cosmetic only. |

## 2. REPEATING / REDUNDANT

| Where | What | Note |
|-------|------|------|
| **Gold rate** | Shown on Dashboard and Pricing | Intentional – summary vs config. Not redundant. |
| **Recent Orders (Dashboard)** vs **Orders page** | Same data source, different scope | Summary vs full list. OK. |
| **Clients** vs **Reports “Top Clients”** | Clients = your saved retailer contacts; Top Clients = derived from orders | Different purposes. OK. |

## 3. LOGIC / DATA BUGS

| Where | What | Issue |
|-------|------|--------|
| **Pricing** vs **Inventory** | Category names | **Inventory (products):** `Ring`, `Earrings`, `Necklace`, `Bracelet`, `Pendant`, `Bangle`, `Chain`, `Other` (singular/mixed). **Pricing rules:** `Rings`, `Necklaces`, `Bangles`, `Earrings`, `Pendants`, `Chains`, `Other` (plural). When Retailer app (or any logic) looks up price by product category, `"Ring"` will **not** match `"Rings"`. Rules will never apply correctly. |
| **Offers** | Category dropdown | Uses plural (`Rings`, `Necklaces`, …). Same mismatch if offer is applied by product category. |

## 4. STORED BUT NOT USED IN THIS APP

| Data | Where stored | Used in portal? |
|------|--------------|------------------|
| **wholesaler_pricing_rules** | Pricing page only | Saved/loaded only on Pricing. Not used for any calculation in Wholesaler app (order prices come from Retailer at order time). **Will matter when Retailer app uses them.** |
| **offers.used_count** | Offers table | Never updated in Wholesaler or Admin. Would be incremented when a retailer redeems an offer (Retailer app TODO). |
| **Settings → Business** (company, GST, PAN, address) | profiles | Saved and shown. Not used elsewhere in portal (e.g. not on invoices). Fine for future use. |

## 5. WHAT IS WORKING AND CONNECTED

- **Dashboard:** Gold rate (admin), product count, order count, revenue (all-time), recent orders, links to Inventory/Orders. All from Supabase.
- **Inventory:** Bulk upload (CSV → products), Quick Add (product + image upload), product list, Publish. All persisted.
- **Orders:** List (your products), accept → updates status + creates settlement, invoice number (trigger). Wired.
- **Settlements:** List, filter, Mark as Received. Created on order accept. Wired.
- **Clients:** Add client, list, stats from orders. Wired.
- **Offers:** Create, list, active/expired. Stored; redemption not in this app.
- **Reports:** Period filter, revenue, top products, top clients, category breakdown. All from orders. Wired.
- **Settings → Profile / Business / Security:** Save and password reset. Wired.

---

## Fixes applied (in code)

1. **Dashboard:** Revenue subtitle changed to **"All time"**. Bell icon removed (no backend); avatar only in header.
2. **Pricing:** **Auto-Sync toggle removed** (it had no behavior).
3. **Reports:** **Export** replaced with text: "Export coming when Retailer orders are live".
4. **Pricing + Offers:** **Category lists aligned** with Inventory: `Ring`, `Earrings`, `Necklace`, `Bracelet`, `Pendant`, `Bangle`, `Chain`, `Other`. Pricing and Offers now match product categories.
5. **Settings → Notifications:** Copy updated to say notifications "will be configurable here once we add the feature"; each row shows "Coming soon".
