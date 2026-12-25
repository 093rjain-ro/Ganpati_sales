# Ganpati Sales — Progress

Shop: Hardware & electrical, single seller, single units + bulk orders.
Origin pincode: 493445 (Chhattisgarh delivery only).
Package name: `ganpati-sales`.
Rule: Never store secret keys in code or this file.

## Plan
- **Phase 1 (DONE — migrations applied):** Next.js + TS + Tailwind/shadcn-style UI + Supabase schema with RLS on every table, email OTP login (rate-limited), `products.csv` importer (`#` as item code, flags `(10)`/`(10pc)`/`(12)`/`(20)`/`(5pcs)` for piece/pack check, ignores `Amount`), mobile-first storefront (search, categories, product page, placeholder images). Upgraded `@supabase/supabase-js` & `@supabase/ssr` for `sb_publishable_*` / `sb_secret_*` keys.
- **Phase 2 (DONE — awaiting user test):** `/admin` panel (server role check on layout + every API route) for products (add/edit/hide/delete with confirmation), stock, prices, bulk price tiers, CSV import with preview (duplicates/missing/pack flags), bulk photo upload matched by item code, shop/GSTIN settings, plus admin-editable pages: contact, privacy, terms, shipping, returns/refunds.
- **Phase 3 (DONE — `0003_phase3.sql` applied; run `0003b_phonepe.sql` and `0003c_security_fixes.sql`):** Editable Chhattisgarh pincode list, delivery rules (`flat`/`zone`/`weight`/`free_above`, else delivery quote request), cart (`localStorage` + server live pricing), server-priced checkout, atomic stock reserve/release/restock/expire RPCs, rate limits, **PhonePe Standard Checkout V2** (OAuth token + `expireAfter: 20m` + webhook SHA256 auth + Order Status API check before expiring unpaid orders + late-payment admin flag + unit tests) + COD, admin order management & status updates, customer cancel/return requests, admin approval & refund recording (releases stock on cancel; restocks returns only after admin confirms).
- **Phase 4 (PENDING):** Bulk price tiers (UI already on products/cart/checkout), bulk & delivery quote requests, order status page, optional HSN/GST invoice.
- **Phase 5 (PENDING):** SMTP setup for login emails, error alerts, health check endpoint, daily backup script/workflow, tests (price, stock, payment), deployment, `OWNER_GUIDE.md`.

## Phase 3 files added/updated
- DB & RLS: `supabase/migrations/0003_phase3.sql` (`weight_kg` on `products`, `delivery_pincodes`, `delivery_rules`, `delivery_quote_requests`, `orders`, `order_items`, plus `create_order_atomic`, `release_order_stock`, `restock_returned_order` RPCs), `0003b_phonepe.sql`, and `0003c_security_fixes.sql` (hardened `prevent_role_change` + `WITH CHECK`, fixed `create_order_atomic` for `phonepe`, added `expire_unpaid_orders`)
- Helpers: `src/lib/{delivery,pricing,orders,phonepe}.ts`
- API routes: `src/app/api/{cart/price,delivery/check,delivery/quote,checkout,payments/phonepe/callback,payments/phonepe/status,payments/phonepe/expire,orders/[id]/cancel,orders/[id]/return}/route.ts` and `src/app/api/admin/{orders/[id],delivery/pincodes,delivery/rules,delivery/quotes/[id]}/route.ts`
- Customer UI: `src/components/{cart-provider,cart-button,add-to-cart-button,cart-client,checkout-client,order-actions-client}.tsx`, `src/app/{cart,checkout,orders,orders/[id]}/page.tsx`, wired into `layout.tsx`, `site-header.tsx`, `account/page.tsx`, `products/[code]/page.tsx`
- Admin UI: `src/app/admin/{delivery,orders,orders/[id]}/page.tsx`, `src/components/admin/{delivery-manager,admin-order-panel}.tsx`, updated `admin/layout.tsx` and `admin/page.tsx`

## Phase 2 files added/updated
- DB & RLS: `supabase/migrations/0002_phase2.sql` (`bulk_price_tiers`, `store_pages` with RLS + default 5 pages)
- Helpers: `src/lib/{auth,csv,pages,validation}.ts`, `src/components/ui/textarea.tsx`
- Admin API routes: `src/app/api/admin/{products,products/[id],categories,import,photos,settings,pages/[slug]}/route.ts`
- Admin UI: `src/app/admin/{layout,page}.tsx`, `src/app/admin/products/{page,new/page,[id]/page}.tsx`, `src/app/admin/{import,photos,settings,pages}/page.tsx`, `src/components/admin/{product-form,toggle-active-button,csv-import-client,bulk-photo-client,settings-form,pages-editor}.tsx`
- Public pages: `src/components/store-page-view.tsx`, `src/app/{contact,privacy,terms,shipping,returns}/page.tsx`, footer links in `src/app/layout.tsx`, Admin button in `src/app/account/page.tsx`, bulk price tier display on `src/app/products/[code]/page.tsx`

## Open items before testing live
- Migrations `0001_phase1.sql`, `0002_phase2.sql`, and `0003_phase3.sql` applied successfully in Supabase SQL Editor.
- Run `supabase/migrations/0003b_phonepe.sql` and `supabase/migrations/0003c_security_fixes.sql` in Supabase SQL Editor.
- Optional for online payments: add `PHONEPE_ENV=sandbox`, `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION`, `PHONEPE_WEBHOOK_USERNAME`, and `PHONEPE_WEBHOOK_PASSWORD` in `.env.local`. (COD works without them.)
- Sign in once via `/login`, then promote your account to admin in SQL Editor: `update public.profiles set role = 'admin' where email = 'your-email@example.com';`
- `products.csv` generated from the 6 product screenshots and imported into Supabase (`114/114` products, `9` categories, `22` flagged "confirm piece or pack").
- Note: `.env.local.txt` was renamed to `.env.local` and Supabase connection succeeded (`.env*.txt` added to `.gitignore`).
