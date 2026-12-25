# Ganpati Sales — Progress

Shop: Hardware & electrical, single seller, single units + bulk orders.
Origin pincode: 493445 (Chhattisgarh delivery only).
Package name: `ganpati-sales`.
Rule: Never store secret keys in code or this file.

## Plan
- **Phase 1 (DONE — migrations applied):** Next.js + TS + Tailwind/shadcn-style UI + Supabase schema with RLS on every table, email OTP login (rate-limited), `products.csv` importer (`#` as item code, flags `(10)`/`(10pc)`/`(12)`/`(20)`/`(5pcs)` for piece/pack check, ignores `Amount`), mobile-first storefront (search, categories, product page, placeholder images). Upgraded `@supabase/supabase-js` & `@supabase/ssr` for `sb_publishable_*` / `sb_secret_*` keys.
- **Phase 2 (DONE — awaiting user test):** `/admin` panel (server role check on layout + every API route) for products (add/edit/hide/delete with confirmation), stock, prices, bulk price tiers, CSV import with preview (duplicates/missing/pack flags), bulk photo upload matched by item code, shop/GSTIN settings, plus admin-editable pages: contact, privacy, terms, shipping, returns/refunds.
- **Phase 3 (PENDING):** Editable Chhattisgarh pincode list, delivery rules (flat/zone/weight/free-above, else quote request), cart, server-priced checkout, atomic stock reserve/release, rate limits, Razorpay test mode (signature + webhook) + COD, admin order management & status updates, customer cancel/return requests, admin approval & refund recording (release stock on cancel; restock returns only after admin confirms).
- **Phase 4 (PENDING):** Bulk price tiers, bulk & delivery quote requests, order status page, optional HSN/GST invoice.
- **Phase 5 (PENDING):** SMTP setup for login emails, error alerts, health check endpoint, daily backup script/workflow, tests (price, stock, payment), deployment, `OWNER_GUIDE.md`.

## Phase 2 files added/updated
- DB & RLS: `supabase/migrations/0002_phase2.sql` (`bulk_price_tiers`, `store_pages` with RLS + default 5 pages)
- Helpers: `src/lib/{auth,csv,pages,validation}.ts`, `src/components/ui/textarea.tsx`
- Admin API routes: `src/app/api/admin/{products,products/[id],categories,import,photos,settings,pages/[slug]}/route.ts`
- Admin UI: `src/app/admin/{layout,page}.tsx`, `src/app/admin/products/{page,new/page,[id]/page}.tsx`, `src/app/admin/{import,photos,settings,pages}/page.tsx`, `src/components/admin/{product-form,toggle-active-button,csv-import-client,bulk-photo-client,settings-form,pages-editor}.tsx`
- Public pages: `src/components/store-page-view.tsx`, `src/app/{contact,privacy,terms,shipping,returns}/page.tsx`, footer links in `src/app/layout.tsx`, Admin button in `src/app/account/page.tsx`, bulk price tier display on `src/app/products/[code]/page.tsx`

## Open items before testing live
- Migrations `0001_phase1.sql` and `0002_phase2.sql` applied successfully in Supabase SQL Editor.
- Sign in once via `/login`, then promote your account to admin in SQL Editor: `update public.profiles set role = 'admin' where email = 'your-email@example.com';`
- Place `products.csv` in the project root folder (or upload via `/admin/import`).
- Note: `.env.local.txt` was renamed to `.env.local` and Supabase connection succeeded (`.env*.txt` added to `.gitignore`).
