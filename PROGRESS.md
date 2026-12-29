# Ganpati Sales — Progress

Shop: Hardware & electrical, single seller, single units + bulk orders.
Origin pincode: 493445 (Chhattisgarh delivery only).
Package name: `ganpati-sales`.
Rule: Never store secret keys in code or this file.

## Plan
- **Phase 1 (DONE — migrations applied):** Next.js + TS + Tailwind/shadcn-style UI + Supabase schema with RLS on every table, email OTP login (rate-limited), `products.csv` importer (`#` as item code, flags `(10)`/`(10pc)`/`(12)`/`(20)`/`(5pcs)` for piece/pack check, ignores `Amount`), mobile-first storefront (search, categories, product page, placeholder images). Upgraded `@supabase/supabase-js` & `@supabase/ssr` for `sb_publishable_*` / `sb_secret_*` keys.
- **Phase 2 (DONE):** `/admin` panel (server role check on layout + every API route) for products (add/edit/hide/delete with confirmation), stock, prices, bulk price tiers, CSV import with preview (duplicates/missing/pack flags), bulk photo upload matched by item code, shop/GSTIN settings, plus admin-editable pages: contact, privacy, terms, shipping, returns/refunds.
- **Phase 3 (DONE — `0003_phase3.sql` applied; run `0003b_phonepe.sql` and `0003c_security_fixes.sql`):** Editable Chhattisgarh pincode list, delivery rules (`flat`/`zone`/`weight`/`free_above`, else delivery quote request), cart (`localStorage` + server live pricing), server-priced checkout, atomic stock reserve/release/restock/expire RPCs, rate limits, **PhonePe Standard Checkout V2** (OAuth token + `expireAfter: 20m` + webhook SHA256 auth + Order Status API check before expiring unpaid orders + late-payment admin flag + unit tests) + COD, admin order management & status updates, customer cancel/return requests, admin approval & refund recording (releases stock on cancel; restocks returns only after admin confirms).
- **Phase 4 (DONE — run `0004_phase4.sql`):** Bulk price tiers UI, customer Bulk & Delivery Quote Requests (`/quotes` + admin reply/quote fields), public Order Status lookup (`/track` + `/api/orders/track`) & visual `OrderStatusTimeline`, printable HSN/GST Tax Invoice (`/orders/[id]/invoice` + `src/lib/invoice.ts`).
- **Phase 5 (DONE):** Health check endpoint (`/api/health`), structured error alerts (`src/lib/alerts.ts` via `ALERT_WEBHOOK_URL`), daily DB backup script (`scripts/backup-db.mjs` / `npm run backup`) + GitHub Actions workflow (`.github/workflows/daily-backup.yml`), unit tests (`tests/{pricing,delivery,orders-and-invoice,phonepe-expiry}.test.mjs`), SMTP & deployment setup in `OWNER_GUIDE.md`.

## Phase 4 & 5 files added/updated
- DB: `supabase/migrations/0004_phase4.sql` (`quote_type`, `requested_items_text`, `quoted_total` on `delivery_quote_requests`)
- Helpers: `src/lib/{invoice,alerts}.ts`, updated `src/lib/{delivery}.ts`
- API routes: `src/app/api/health/route.ts`, `src/app/api/orders/track/route.ts`, updated `src/app/api/{delivery/quote,admin/delivery/quotes/[id],checkout,auth/otp,payments/phonepe/expire}/route.ts`
- UI: `src/app/{quotes,track,orders/[id]/invoice}/page.tsx`, `src/components/{quotes-client,track-order-client,order-status-timeline,print-button}.tsx`, updated `orders/[id]/page.tsx`, `admin/orders/[id]/page.tsx`, `components/admin/delivery-manager.tsx`, `site-header.tsx`, `layout.tsx`, `account/page.tsx`, `products/[code]/page.tsx`
- Ops, Tests & Docs: `scripts/backup-db.mjs`, `.github/workflows/daily-backup.yml`, `tests/{pricing,delivery,orders-and-invoice}.test.mjs`, `OWNER_GUIDE.md`, `.env.example`, `.gitignore`, `package.json`

## Open items before go-live
- Migrations `0001_phase1.sql`, `0002_phase2.sql`, and `0003_phase3.sql` applied successfully in Supabase SQL Editor.
- Run remaining migrations in order: `0003b_phonepe.sql` → `0003c_security_fixes.sql` → `0004_phase4.sql` (checked `supabase/migrations/`: there is no `0003d` file).
- Configure Custom SMTP in Supabase Auth (see `OWNER_GUIDE.md`) before production launch.
- Optional for online payments / monitoring: configure PhonePe keys, `ALERT_WEBHOOK_URL`, and `CRON_SECRET` in `.env.local` (and GitHub Actions secrets for automated backups).
- Restore one backup (`npm run backup`) into a test project to verify backup recovery.
- Test `/track` with a wrong phone or email and confirm it reveals nothing about the order.
- Complete one full COD order and one PhonePe sandbox order, including a failed payment.
- Have a CA review a generated invoice (`/orders/[id]/invoice`) for GSTIN, invoice numbering, HSN codes, tax rates, and tax on delivery charges.
