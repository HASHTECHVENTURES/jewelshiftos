# Deploy all 4 portals on Vercel

Create **4 separate Vercel projects**, all from the same repo: `HASHTECHVENTURES/jewelshiftos`.

For each project:

1. **Import from GitHub** → select `HASHTECHVENTURES/jewelshiftos`.
2. **Root Directory** → click Edit and set to the app folder below.
3. **Project Name** → use the name below (or any name you like).
4. **Build and Output Settings** → already set by `vercel.json` in each app (install from monorepo root, Vite build, output `dist`). Override only if needed:
   - **Install Command:** `npm install --prefix=../..`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
5. **Environment Variables** → add your Supabase (and any other) env vars for that app (same as in `.env` locally).
6. Click **Deploy**.

| Portal     | Root Directory   | Project name (suggestion)   |
|-----------|------------------|----------------------------|
| Admin     | `apps/admin`     | jewelshiftos-admin         |
| Wholesaler| `apps/wholesaler`| jewelshiftos-wholesaler    |
| Retailer  | `apps/retailer`  | jewelshiftos-retailer      |
| Customer  | `apps/customer`  | jewelshiftos-customer      |

Each portal will get its own URL, e.g. `jewelshiftos-admin.vercel.app`.

**Env vars:** Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (and any other `VITE_*` you use) in each project’s **Settings → Environment Variables** so the app can talk to Supabase in production.
