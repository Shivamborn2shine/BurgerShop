# Automatic Order-Status WhatsApp Foundation — Setup Guide

> **Current Status:** **LOCAL, DISABLED-BY-DEFAULT FOUNDATION ONLY.**
> - No live/remote database migration has been applied.
> - No Meta/provider credentials are configured.
> - No provider requests or messages are sent.
> - All master and per-event switches default to `false`.
> - Existing manual `wa.me` links (`WA`, `⭐ Review WA`, CRM Win-Back, Day-Close Report) remain completely unchanged.

This guide documents what was added locally and the exact steps required **only after** you decide to activate automatic transactional order-status WhatsApp updates.

---

## 1. What Is Implemented Locally

| Layer | File | Purpose |
|---|---|---|
| Additive SQL migration | [20261224094500_whatsapp_order_notifications.sql](supabase/migrations/20261224094500_whatsapp_order_notifications.sql) | Adds outlet switches (all `false`), `store_id` tenant scoping, separate `whatsapp_updates_opt_in`, `whatsapp_opt_outs`, `whatsapp_notifications` outbox, trigger covering every persisted status change, and service-role-only claim/finalize/webhook RPCs. |
| Shared client types & validation | [orderTypes.ts](src/lib/orderTypes.ts) | Adds `whatsappUpdatesOptIn` (never derived from `marketingConsent`) and optional `whatsapp_auto_enabled` / `whatsapp_events` / `whatsapp_daily_cap` settings defaults (`false` / `0`). |
| Unchecked opt-in UI | [Tray.tsx](src/features/Tray.tsx), [CounterPosDrawer.tsx](src/components/CounterPosDrawer.tsx), [strings.ts](src/i18n/strings.ts) | Separate, unchecked-by-default `"Send me order status updates on WhatsApp (optional)"` checkbox in EN/HI/Hinglish. Counter POS shows the checkbox only when a valid 10-digit mobile is entered. |
| Order API & Demo Engine | [api/orders.ts](api/orders.ts), [orderApi.ts](src/lib/orderApi.ts), [demoOrders.ts](src/lib/demoOrders.ts) | Forwards `p_whatsapp_updates_opt_in` with backward-compatible fallback (`PGRST202`) if the migration has not yet been applied to Postgres. |
| Core helpers | [api/_lib/whatsappCore.ts](api/_lib/whatsappCore.ts) | Mobile normalization/E.164, canonical SHA-256 hashing (`mobile_hash` + `mobile_last4`), template sanitization, pre-dispatch eligibility recheck, retry backoff, timing-safe secret comparison, raw HMAC verification, and `STOP` / `UNSUBSCRIBE` webhook parsing. |
| Provisional provider adapter | [api/_lib/metaCloudAdapter.ts](api/_lib/metaCloudAdapter.ts) | Configurable Meta Cloud API adapter with strict outcome classification (`sent`, `retryable_failure`, `permanent_failure`, `ambiguous_outcome`). |
| Durable outbox dispatcher | [api/_lib/whatsappDispatcher.ts](api/_lib/whatsappDispatcher.ts) | Atomic claim worker that rechecks every consent, opt-out, switch, status, and cap gate right before dispatch. Never retries `ambiguous` sends. |
| Server endpoints | [api/whatsapp/dispatch.ts](api/whatsapp/dispatch.ts), [api/whatsapp/webhook.ts](api/whatsapp/webhook.ts) | Authenticated `POST` dispatch worker and raw-body HMAC-verified `GET`/`POST` Meta webhook endpoint. |
| Offline/mocked tests | [tests/whatsapp.test.ts](tests/whatsapp.test.ts), [tests/ordering.test.ts](tests/ordering.test.ts) | Unit, outbox concurrency, ambiguity safety, handler auth/HMAC, and migration static checks. |

---

## 2. Consent, Privacy & Tenant-Isolation Rules

- **Strict consent separation:** `orders.whatsapp_updates_opt_in` defaults to `false` and is completely independent from `orders.marketing_consent`. Legacy orders and orders with only `marketing_consent = true` are **never** eligible for automatic order-status messages.
- **Minimal PII:** `whatsapp_notifications` and `whatsapp_opt_outs` store **only** `mobile_hash` (SHA-256 hex of canonical `91XXXXXXXXXX`) and `mobile_last4`. They do **not** store raw phone numbers, customer names, kitchen notes, or rendered message bodies.
- **Tenant isolation:** `store_id` anchors `staff_users`, `orders`, `whatsapp_opt_outs`, and `whatsapp_notifications`. RLS restricts staff reads/opt-out management via `private.is_staff_for_store(store_id)`. Outbox claim/finalize/webhook RPCs are executable by `service_role` only.
- **No blind retry of ambiguous sends:** Timeouts (`AbortError`/`ETIMEDOUT`), mid-flight socket drops (`ECONNRESET`), `500`/`502`/`504`, or `2xx` responses missing `messages[0].id` are marked `status = 'ambiguous'`, `outcome_certainty = 'ambiguous'`, `next_retry_at = null` and are never re-claimed automatically.

---

## 3. Environment Variables (Server-Only)

Never prefix any variable below with `VITE_`. Add them only to your server environment (Vercel / hosting provider) when ready to activate:

| Variable | Required for | Default | Purpose |
|---|---|---|---|
| `WHATSAPP_AUTO_DISPATCH_ENABLED` | Dispatch | `false` | Master env kill-switch. Must equal `"true"` to claim/send. |
| `WHATSAPP_DISPATCH_SECRET` | Dispatch | *(unset)* | Shared secret checked in `X-WhatsApp-Dispatch-Secret` or `Authorization: Bearer`. Endpoint fails closed (`503`) if unset. |
| `SUPABASE_URL` | Dispatch & Webhook | *(unset)* | Supabase Project URL. |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | Dispatch & Webhook | *(unset)* | Server-only service key (never anon/publishable key). |
| `WHATSAPP_PHONE_NUMBER_ID` | Dispatch | *(unset)* | Meta Cloud API Phone Number ID. |
| `WHATSAPP_ACCESS_TOKEN` | Dispatch | *(unset)* | Meta System User permanent token. |
| `WHATSAPP_APP_SECRET` | Webhook `POST` | *(unset)* | Meta App Secret used to verify `X-Hub-Signature-256` against raw request bytes. |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Webhook `GET` | *(unset)* | Verification token matched against `hub.verify_token`. |
| `WHATSAPP_META_API_VERSION` | Dispatch | *(unset)* | **Required when enabled.** Set to a verified Meta Graph API version matching `/^v\d+\.\d+$/`. Left blank so unverified versions are never assumed; fails closed (`503` / `ADAPTER_NOT_CONFIGURED`). |
| `WHATSAPP_META_BASE_URL` | Dispatch | `https://graph.facebook.com` | Configurable API base URL (useful for staging mocks). |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Dispatch | `en` | Approved template language code. |
| `WHATSAPP_HTTP_TIMEOUT_MS` | Dispatch | `8000` | Request timeout (1000–30000 ms). |
| `WHATSAPP_PHONE_NUMBER_STORE_MAP` | Webhook `POST` | *(unset)* | Optional JSON object mapping Meta `metadata.phone_number_id` → positive integer `store_settings.id` (e.g., `{"12345":1}`). If omitted or key not present, falls back to DB lookup on unique `store_settings.whatsapp_phone_number_id`. **Never falls back to store `1`;** unmapped STOP opt-outs fail closed (`503`). |
| `WHATSAPP_INCLUDE_ORDER_URL_BUTTON` | Dispatch | `false` | Set `"true"` only if your Meta `received`/`preparing` templates declare a dynamic URL button at index `0`. |
| `WHATSAPP_DISPATCH_MODE` | Dispatch | `template` | `"template"` (default, production) or `"text_24h"` (opt-in staging test sending factual order text inside an open 24h customer service window). |
| `WHATSAPP_TEMPLATE_*` | Dispatch | `hh_order_*` | Override provisional template names (`RECEIVED`, `PREPARING`, `READY`, `COMPLETED`, `CANCELLED`). Setting a name to `hello_world` sends 0 parameters automatically. |

### Zero-Approval Staging Test Options (Preview Only)
1. **Built-in `hello_world` template (0 params, no inbound message needed):**
   - Set `WHATSAPP_TEMPLATE_READY=hello_world` and `WHATSAPP_TEMPLATE_LANGUAGE=en_US` in Vercel Preview (keep `WHATSAPP_DISPATCH_MODE=template`).
2. **Real formatted order text inside a 24h window:**
   - Send `Hi` from your test phone to your Meta WhatsApp number once to open the 24h customer-service window.
   - Set `WHATSAPP_DISPATCH_MODE=text_24h` in Vercel Preview. Once custom `UTILITY` templates are approved, switch back to `WHATSAPP_DISPATCH_MODE=template` and remove temporary overrides.

---

## 4. Provisional Meta Cloud API Template Requirements

Create these as **`UTILITY`** templates in Meta Business Manager. Keep the wording strictly factual (no coupons, offers, or review incentives), or Meta may reclassify them as `MARKETING`:

| Event | Default Name | Body Parameters (in order) | Optional URL Button (`index: 0`) |
|---|---|---|---|
| `received` | `hh_order_received` | `{{1}}` token (`HH-007`), `{{2}}` service (`Dine-in T-02` / `Takeaway`), `{{3}}` amount (`Rs 150`) | Order UUID suffix |
| `preparing` | `hh_order_preparing` | `{{1}}` token, `{{2}}` service | Order UUID suffix |
| `ready` | `hh_order_ready` | `{{1}}` token, `{{2}}` amount | None |
| `completed` | `hh_order_completed` | `{{1}}` token, `{{2}}` amount | None |
| `cancelled` | `hh_order_cancelled` | `{{1}}` token, `{{2}}` reason | None |

---

## 5. Activation Steps (Do NOT Execute Until Approved)

1. **Apply migration to staging first:** Run `supabase/migrations/20261224094500_whatsapp_order_notifications.sql` in a staging Supabase project (note: `supabase/schema.sql` remains untouched as the base schema; apply this migration incrementally after `schema.sql`).
2. **Verify defaults:** Confirm `store_settings.whatsapp_auto_enabled = false` and all keys in `store_settings.whatsapp_events` are `false`.
3. **Configure Meta Business Portfolio & Test Number:** Verify the business portfolio, attach a dedicated phone number (not active on the standard WhatsApp / WA Business app), submit the `UTILITY` templates, and obtain a System User permanent token + App Secret.
4. **Configure server env vars** in Vercel (keeping `WHATSAPP_AUTO_DISPATCH_ENABLED=false` initially).
5. **Register Meta webhook:** Point Meta callback URL to `https://<your-domain>/api/whatsapp/webhook` with `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, and subscribe to `messages` events (covers both delivery statuses and inbound `STOP` replies).
6. **Wire outbox dispatch trigger:** Configure a Supabase Database Webhook (or scheduled job) to send `POST https://<your-domain>/api/whatsapp/dispatch` with header `X-WhatsApp-Dispatch-Secret: <WHATSAPP_DISPATCH_SECRET>` whenever a row is inserted into `public.whatsapp_notifications` (and optionally a periodic retry sweep for definite `failed` rows with `next_retry_at <= now()`).
7. **Staging E2E test:** Test with Meta's test number and whitelisted test recipients before enabling production billing:
   - Verify unconsented order (even with `marketing_consent = true`) enqueues nothing.
   - Verify consented order enqueues 1 row per enabled event and updates `sent → delivered → read`.
   - Verify replying `STOP` creates a row in `whatsapp_opt_outs` (hashed mobile only) and blocks subsequent sends.
   - Verify `expire_stale_orders()` / lazy expiry triggers `cancelled` only when opted in and enabled.
8. **Enable in production:** Flip `WHATSAPP_AUTO_DISPATCH_ENABLED=true`, then flip `store_settings.whatsapp_auto_enabled = true` and **only** the approved keys in `store_settings.whatsapp_events`, plus set a sensible `whatsapp_daily_cap` (e.g., `300`).

---

## 6. Known Schema Limitations (Before Multi-Store Onboarding)

- **Base `supabase/schema.sql` is single-store today:** `public.store_settings` has `check (id = 1)` and `public.orders` has `unique (order_date, token_no)`. Before onboarding a second outlet, replace those constraints with a multi-store `store_settings` key and `unique (store_id, order_date, token_no)`, and update `place_order` / token locking per `store_id`.
- **Per-store webhook routing:** Populate `store_settings.whatsapp_phone_number_id` (and/or `WHATSAPP_PHONE_NUMBER_STORE_MAP`) before registering webhooks. Any `STOP` opt-out whose `metadata.phone_number_id` is missing or unmapped returns `503` without writing to another store.
- **No blind retries:** Definite `failed` rows with `next_retry_at = null` (permanent errors, exhausted retries, webhook `failed` updates) are never re-claimed. HTTP `500`/`502`/`503`/`504` (without an explicit Meta rate-limit code), timeouts, socket resets, and `2xx` without message ID are marked `ambiguous` and never retried automatically. Call `public.mark_stale_sending_ambiguous(5)` on a schedule to move crashed in-flight claims to `ambiguous`.

---

## 7. Decisions Required Before Activation

1. **Event scope:** Enable only `ready` + `cancelled` (lowest cost) or also `received` / `preparing` / `completed`?
2. **Provider choice:** Confirm direct **Meta WhatsApp Cloud API** vs. an Indian BSP (Interakt, AiSensy, WATI, Gupshup, Twilio).
3. **Dedicated phone number & business verification:** Confirm which number will be dedicated to Cloud API and whether Meta Business Portfolio verification is ready.
4. **Template wording & language:** Confirm final English (and optional Hindi) template text and whether `received`/`preparing` should include the dynamic order-tracking URL button.
5. **Dispatcher hosting & retry schedule:** Confirm Vercel `POST /api/whatsapp/dispatch` triggered by Supabase Database Webhook / cron vs. migrating the worker to a Supabase Edge Function.
6. **Daily send cap:** Choose the per-outlet `whatsapp_daily_cap` safeguard (`0` = unlimited).
7. **Marketing consent default:** Decide separately whether to change the existing pre-checked `marketingConsent` checkbox in `src/features/Tray.tsx` to unchecked by default.
