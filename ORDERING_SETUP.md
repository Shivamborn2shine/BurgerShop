# Hunger Hub Ordering — Free 5-Minute Go-Live Setup (Vercel + Supabase)

Everything is built and works in **Local Demo Mode** out of the box (no env vars required to test `/tray` → `/order/:id` → `/counter` across two browser tabs).

Follow the steps below to switch to live production on **Supabase Free + Vercel Free**.

---

## 1. Before You Go Live — Owner Confirmations
- **Menu price check (IMPORTANT):** Confirm every price in [menu.ts](merchants/hunger-hub/data/menu.ts) matches what the owner charges (remember live-site prices differed from the printed A4 menu). If you edit `merchants/hunger-hub/data/menu.ts`, re-run:
  ```bash
  npm run db:seed-sql
  ```
- **Counter WhatsApp number:** Needed for owner/backup alerts (customers already get a free `wa.me` "Your order is ready" link directly from `/counter` — zero API cost).
- **Opening hours & table count:** Default table quick-picks are `T-01` to `T-08` (custom table numbers can also be typed).

---

## 2. Create a Free Supabase Project (~2 min)
1. Go to [supabase.com](https://supabase.com) → **New Project**.
2. Choose **South Asia (Mumbai)** (`ap-south-1`) for fastest latency in India.
3. Wait ~60 seconds for the database to start.

## 3. Run Schema + Menu Seed (~1 min)
1. Open **SQL Editor → New Query** in Supabase.
2. Paste the entire contents of [supabase/schema.sql](supabase/schema.sql) and click **Run**.
   - Creates `menu_items`, `store_settings`, `staff_users`, `orders`, `order_items`, `order_rate_limits` with strict RLS & explicit 2026 `GRANT`s.
   - Creates `place_order(...)` (server-side prices + IST daily token lock `HH-001…` + idempotency + 30s rate limit + max 3 active orders per mobile + 15-min auto-expiry).
   - Creates `get_order_status(...)` (public single-order UUID lookup with masked mobile number).
   - Enables Supabase Realtime on `orders`, `menu_items`, and `store_settings`.
3. Paste the entire contents of [supabase/seed.sql](supabase/seed.sql) and click **Run**.
   - Seeds all 48 dishes / 59 variants from `merchants/hunger-hub/data/menu.ts`.

## 4. Create Counter Staff Login (~1 min)
1. Go to **Authentication → Users → Add user → Create new user**.
2. Enter the counter email & strong password (tick **Auto Confirm User**).
3. Copy the new user's **UUID** and run in **SQL Editor**:
   ```sql
   insert into public.staff_users (user_id, display_name, role)
   values ('<PASTE_USER_UUID_HERE>', 'Hunger Hub Counter', 'admin');
   ```
   *(Optional: disable public sign-ups under Authentication → Sign In / Providers → Email.)*

## 5. Add Environment Variables to Vercel (~1 min)
In **Supabase → Project Settings → API**, copy your Project URL, **Publishable key** (or legacy `anon` key), and **Secret key** (or legacy `service_role` key).

In **Vercel → Project → Settings → Environment Variables**, add:
| Variable | Where used | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser bundle | Supabase Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser bundle | Safe public key (`anon` also supported) |
| `SUPABASE_URL` | `/api/orders` serverless | Same Supabase Project URL |
| `SUPABASE_SECRET_KEY` | `/api/orders` serverless | **SECRET — never prefix with `VITE_`** |
| `ORDER_RATE_LIMIT_SALT` | `/api/orders` serverless | Optional random string for IP hashing |
| `GROQ_API_KEY` | `/api/review` serverless | Already used for AI review drafting |

Redeploy on Vercel.

---

## 6. End-to-End Test Checklist
1. Open `/menu`, add 2 items, go to `/tray`.
2. Fill Name + 10-digit mobile, pick Dine-in `T-03`, tap **Place Order**.
3. Confirm redirect to `/order/<uuid>` with token `HH-001`, status **Received**, and 15-min countdown.
4. Open `/counter` on another device/tab, sign in, tap **Bell ON**.
5. Confirm `HH-001` appears live with sound chime + highlight.
6. Tap **Accept & Start** → customer screen updates live to **Preparing**.
7. Tap **Print KOT** → verify 80mm thermal receipt layout in print preview.
8. Tap **Mark Ready** → customer screen updates live to **Ready**; test **WhatsApp** `wa.me` link.
9. Toggle **Paid** and tap **Complete** → customer sees **Completed** + "Share your experience" review link.
10. Double-check anti-fake rules: try ordering again within 30s (cooldown message) and toggle **Pause Ordering** from `/counter`.

---

## 7. Security Summary
- **Server-side pricing only:** Client sends only `menuItemId` + `qty`; Postgres reads real prices from `menu_items`.
- **Zero anonymous PII leak:** `anon` has NO `SELECT` on `orders` or `order_items`. Customers can only read a single order via `get_order_status(uuid)` with masked mobile (`••••••4321`).
- **Locked RPC:** `place_order` is executable ONLY by `service_role` inside `/api/orders`, so IP rate limiting cannot be bypassed.
- **No reused tokens:** Cancelled and expired orders stay in `orders` so `HH-###` tokens are strictly sequential per IST day.

## 8. QR Standee Tip
Print two distinct standees (or one with **Order** + **Review** buttons):
- **Table / Counter Order QR:** `https://thehungerhub.vercel.app/menu` (or table QR `/q/tbl-...`)
  Headline: *"Scan → Order → Get Token → Pay at Counter"*
- **Review QR:** `https://thehungerhub.vercel.app/review`
