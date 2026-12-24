# The Hunger Hub × OneScan360

Mobile-first food storefront + honest AI review studio for **The Hunger Hub — Cafe & Restro**.

**Stack:** React 18 + TypeScript + Vite · Tailwind CSS · Framer Motion · React Router · Vercel serverless function → Groq.
(Vercel was chosen to match the previous OneScan360 deployments. Initial JS is about 118 KB gzipped and every page is lazy-loaded.)

## Run
```bash
npm install
npm run dev        # http://localhost:5173  (review uses the built-in Smart composer; /api only runs on Vercel)
npm test           # composer + craving engine tests
npm run build
vercel dev         # optional: runs /api/review locally with GROQ_API_KEY in .env
```

## What's built
| Area | Notes |
|---|---|
| "Perfect Bite" intro | Burger assembles layer by layer, ≤2 s. Skippable, shown once per session, static when reduced-motion is on. The page renders underneath it. |
| Home | Red hero, quick actions (only verified ones show), category rail, featured dishes, interactive anatomy, review band, gallery, visit info |
| Menu | Photo ↔ printed-list views share one data source. Search covers EN/HI/Hinglish names and aliases, plus category, veg/non-veg and availability filters. |
| Dish page | Deep links, size picker, exploded **food anatomy** (labelled illustrative) |
| Craving Engine | Deterministic ranking with reason chips. Budget and diet are hard filters. |
| Food Tray | Local only, labelled "not an order". Prices in paise, 20-per-item cap, survives refresh. |
| Review Studio | 3 steps: what you tried → mood + highlights for each dish + "could be better" + your own words → EN / Hinglish / Hindi, short/detailed, **regenerate**, edit, Copy & open Google |
| Private feedback | Separate sheet. `/api/feedback` returns 503 until Supabase is connected, and guests are told honestly. |
| Table QR | `/q/:token` → table context ("You're at T-03"). Bad tokens fall back to the normal site. |
| i18n | English, हिन्दी, Hinglish. Language choice is saved in local storage. |

### How the review stays smart *and* honest
- **Never the same review twice:** large phrase banks and shuffled sentence shapes give hundreds of wordings for the same picks in each language. The phone stores only fingerprints (short hashes) of reviews it copied, never the text. New drafts and "New version" skip anything already used or already shown.
- Every chip is a statement from the customer. The composer and the AI only rephrase what the customer picked, plus the note they typed.
- Negative chips stay in the draft. The mood sets the tone. Positive, mixed and negative visits all get the same Google button. No star gate.
- "I'd come back" and "I'd recommend" appear only if the customer picks them.
- AI path: `api/review.ts` sends Groq structured facts and strict rules, then validates the output (no stars, no URLs, length checked). If there's no key, a timeout or a bad response, the seeded local composer takes over, so the flow never blocks.
- The customer edits the draft and posts it themselves. They choose their own stars on Google.

## Menu source
`src/data/menu.ts` is transcribed from the restaurant's printed **pure-veg** menu (Dec 2026) and owner confirmations:
53 items in 8 categories. 15 items are **Coming soon** (`comingSoon: true`): shown with a badge and price, never addable or recommended.
Coming-soon names that were blacked out on the card are read from the visible letters. Owner to confirm the spelling:
Potato / Chana / Paneer Wrap, Paneer Fried Rice, Veg Manchurian, Chilli Paneer, Chilli Paneer Bowl, Manchurian Bowl,
Hot Chocolate, Banana / Chocolate / Oreo / KitKat Shake. Not added: the noodle/rice combo (no price) and "A… paneer ₹30" under Soup (unreadable).
To launch one, set `comingSoon` off and its variant `available: true` (`single(...)` instead of `soon(...)`).

## Business details
`src/data/business.ts`: Google Place ID `ChIJrfSK7p7XCDkR_RwCaJsmfUM` (verified listing), review link, Maps link, address, coordinates.
Logo assets in `public/brand/` (cut from the owner's artwork). Phone, WhatsApp, Instagram and hours still blank.

## Before going live (owner data, in `src/data/business.ts` + `src/data/menu.ts`)
- [x] Real menu and prices (`demoMenu: false`)
- [x] Google review link, Maps link, address (from Place ID)
- [ ] Phone / WhatsApp / Instagram / hours
- [x] Logo artwork · [ ] real food photos
- [ ] Ingredient and allergen confirmation for anatomy layers
- [ ] Table list, then swap demo QR tokens for server-validated random tokens
- [ ] Vercel env: `GROQ_API_KEY`, `GROQ_MODEL`

## Not built yet (PRD milestone M5+)
Admin dashboard (menu CMS, QR export, analytics, feedback inbox), Supabase schema/RLS, durable rate limiting, consent-based analytics.

## OneScan360 merchant core

Since 2026-12-25 this site runs on the shared OneScan360 core (`src/core/`). Everything specific to this business is in `merchants/hunger-hub/`, which is the default merchant (`package.json → onescan360.merchant`). No Vercel env change is needed. `merchants/demo-salon/` is a fictional test fixture and is never deployed. To update the core, see [CORE.md](CORE.md). The synced template commit is in `CORE-VERSION`.
