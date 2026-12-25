# Ganpati Sales — Progress

Shop: Hardware & electrical, single seller, single units + bulk orders.
Origin pincode: 493445 (Chhattisgarh delivery only).
Package name: `ganpati-sales`.
Rule: Never store secret keys in code or this file.

## Plan
- **Phase 1 (DONE — awaiting user test):** Next.js + TS + Tailwind/shadcn-style UI + Supabase schema with RLS on every table, email OTP login (rate-limited), `products.csv` importer (`#` as item code, flags `(10)`/`(10pc)`/`(12)`/`(20)`/`(5pcs)` for piece/pack check, ignores `Amount`), mobile-first storefront (search, categories, product page, placeholder images).
- **Phase 2 (PENDING):** `/admin` panel (server role check) for products, stock, prices, bulk tiers, CSV import preview (duplicates/blanks), bulk photo upload matched by item code, confirm-before-delete, shop/GSTIN settings, plus admin-editable pages: contact, privacy, terms, shipping, returns/refunds.
- **Phase 3 (PENDING):** Editable Chhattisgarh pincode list, delivery rules (flat/zone/weight/free-above, else quote request), cart, server-priced checkout, atomic stock reserve/release, rate limits, Razorpay test mode (signature + webhook) + COD, admin order management & status updates, customer cancel/return requests, admin approval & refund recording (release stock on cancel; restock returns only after admin confirms).
- **Phase 4 (PENDING):** Bulk price tiers, bulk & delivery quote requests, order status page, optional HSN/GST invoice.
- **Phase 5 (PENDING):** SMTP setup for login emails, error alerts, health check endpoint, daily backup script/workflow, tests (price, stock, payment), deployment, `OWNER_GUIDE.md`.

## Phase 1 files created
- Config: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `components.json`, `eslint.config.mjs`, `.gitignore`, `.env.example`
- DB & security: `supabase/migrations/0001_phase1.sql` (tables: `profiles`, `categories`, `products`, `shop_settings`, `rate_limits`; RLS on every table; `is_admin()`; role-escalation guard; `check_rate_limit()` RPC for service role only; `product-images` bucket policies)
- Supabase & helpers: `src/lib/supabase/{client,server,admin}.ts`, `src/lib/rate-limit.ts`, `src/lib/products.ts`, `src/lib/utils.ts`, `src/middleware.ts`
- Auth: `src/app/api/auth/{otp,verify,logout}/route.ts`, `src/app/auth/callback/route.ts`, `src/components/login-form.tsx`, `src/app/login/page.tsx`, `src/app/account/page.tsx`
- UI & storefront: `src/app/{globals.css,layout.tsx,page.tsx,loading.tsx,error.tsx,not-found.tsx}`, `src/app/products/[code]/page.tsx`, `src/components/{site-header,product-image}.tsx`, `src/components/ui/{button,input,badge,card}.tsx`
- Importer: `scripts/import-products.mjs` (supports `--dry-run` and custom CSV path)

## Open items before testing live
- Place `products.csv` in the project root folder (folder was empty when Phase 1 started).
- Copy `.env.example` to `.env.local`, add Supabase project keys, and run `supabase/migrations/0001_phase1.sql`.
