# Ganpati Sales — Owner & Operations Guide

Shop: **Ganpati Sales** (Hardware & Electrical · Origin Pincode `493445`, Chhattisgarh)

---

## 1. Initial Database & Admin Setup
Run all Supabase migrations in order in **Supabase Dashboard -> SQL Editor**:
1. `supabase/migrations/0001_phase1.sql`
2. `supabase/migrations/0002_phase2.sql`
3. `supabase/migrations/0003_phase3.sql`
4. `supabase/migrations/0003b_phonepe.sql`
5. `supabase/migrations/0003c_security_fixes.sql`
6. `supabase/migrations/0004_phase4.sql`

Promote your owner account to admin (after signing in once at `/login`):
```sql
update public.profiles
set role = 'admin'
where email = 'your-email@example.com';
```

---

## 2. SMTP Setup for Reliable Login Emails (OTP)
Supabase's built-in email sender is rate-limited (~2 emails/hour). Before going live:
1. Choose an SMTP provider (e.g., **Resend**, **Brevo**, **Zoho Mail**, or **Amazon SES**).
2. In **Supabase Dashboard -> Authentication -> Emails -> SMTP Settings**, enable **Custom SMTP** and fill in:
   - **Sender email** (e.g. `no-reply@yourdomain.com`) and **Sender name** (`Ganpati Sales`)
   - **Host**, **Port** (`465` or `587`), **Username**, **Password**
3. Under **Authentication -> URL Configuration**, set **Site URL** to your live domain (matching `NEXT_PUBLIC_APP_URL`) and add `https://yourdomain.com/auth/callback` to **Redirect URLs**.
4. Test login at `/login` to verify the 6-digit OTP email arrives within a few seconds.

---

## 3. Daily Store Operations (`/admin`)
- **Products (`/admin/products`)**: Add, edit, hide/show, set `weight_kg`, HSN/SAC, GST %, and bulk price tiers (`min_qty` + `unit_price`).
- **CSV Import (`/admin/import`)**: Preview duplicates, missing fields, and `(10)`/`(10pc)` pack-check flags before importing.
- **Bulk Photos (`/admin/photos`)**: Upload images named by item code (e.g. `12.jpg` -> item `#12`).
- **Delivery & Quotes (`/admin/delivery`)**:
  - Manage Chhattisgarh pincodes (bulk paste supported) and COD allowance per pincode.
  - Manage rules (`free_above` -> `weight` -> `zone` -> `flat`).
  - Reply to **Bulk & Delivery Quote Requests** (customers submit at `/quotes`) with quoted items total, delivery charge, and notes.
- **Orders & Invoices (`/admin/orders`)**:
  - Update order status (`confirmed` -> `packed` -> `shipped` -> `delivered`).
  - Click **View / Print Invoice** on any order (`/orders/[id]/invoice`) for an HSN/GST (CGST + SGST) tax invoice or bill of supply.
  - Customers can also track order status publicly at `/track` using their order number (e.g. `GS-01001`) + phone/email.
  - **Returns & Refunds**: Approve returns first, then inspect returned physical stock before clicking **Confirm restock**.
  - **Late PhonePe Payments**: Orders flagged with `[LATE_PAYMENT_REVIEW]` succeeded after the 20-minute stock hold expired — verify live stock before fulfilling or issuing a refund.
- **Shop Info & Pages (`/admin/settings`, `/admin/pages`)**: Set GSTIN (appears on invoices), shop address/phone/email, and edit Contact, Privacy, Terms, Shipping, and Returns pages.

---

## 4. PhonePe Online Payments
- **Sandbox (UAT)**: Keep `PHONEPE_ENV=sandbox` with sandbox credentials in `.env.local` / hosting env vars.
- **Production (Go-live)**:
  1. Set `PHONEPE_ENV=production` and replace `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION`, `PHONEPE_WEBHOOK_USERNAME`, `PHONEPE_WEBHOOK_PASSWORD`.
  2. Configure the PhonePe webhook URL to `https://yourdomain.com/api/payments/phonepe/callback`.
- COD orders work even if PhonePe variables are not configured.

---

## 5. Health Check & Error Alerts
- **Health endpoint**: `GET /api/health` checks Supabase connectivity and confirms environment flags (`supabase`, `adminKey`, `phonepe`, `alerts`, `cronSecret`) without exposing secrets. Point an uptime monitor (e.g. UptimeRobot / Better Stack) at `/api/health`.
- **Error alerts**: Set `ALERT_WEBHOOK_URL` (Discord, Slack, or custom webhook URL) to receive instant notifications when critical server errors occur (checkout failures, PhonePe callback/expiry errors, OTP send errors).

---

## 6. Daily Backups & Maintenance
- **Manual backup anytime**:
  ```bash
  npm run backup
  ```
  Exports all database tables into `backups/YYYY-MM-DD/*.json` and automatically removes backup folders older than `BACKUP_KEEP_DAYS` (default `30`). (`backups/` is git-ignored.)
- **Automated daily GitHub Actions backup**: `.github/workflows/daily-backup.yml` runs daily at **2:00 AM IST** (`30 20 * * *` UTC). Add these repository secrets in GitHub (**Settings -> Secrets and variables -> Actions**):
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `SUPABASE_SECRET_KEY`
  - Optional: `APP_URL` (e.g. `https://yourdomain.com`) and `CRON_SECRET` to also run health check & expired PhonePe order reconciliation daily.

---

## 7. Deployment & Go-Live Checklist
1. Push repository to GitHub (never commit `.env.local`, `products.csv`, screenshots, or `backups/`).
2. Import project in Vercel (or run `npm run build && npm start` on a Node 22+ server) and set all environment variables from `.env.example` (including live `NEXT_PUBLIC_APP_URL`).
3. Run migrations in order in Supabase SQL Editor: `0001_phase1.sql` → `0002_phase2.sql` → `0003_phase3.sql` → `0003b_phonepe.sql` → `0003c_security_fixes.sql` → `0004_phase4.sql` (there is no `0003d` migration in this repo).
4. Run `npm test` and `npm run build`, and verify `/api/health` returns `200 OK`.
5. Restore one backup (`npm run backup`) into a separate test Supabase project to confirm the backup/restore flow works before relying on it.
6. Test `/track` with a valid order number and a **wrong** phone/email — confirm it reveals nothing about the order (returns a generic not-found message).
7. Place one full **COD** order and one **PhonePe sandbox** order, including a **failed payment** (confirm stock is released on failure).
8. Ask a CA to review a printed invoice (`/orders/[id]/invoice`): GSTIN, invoice numbering, HSN codes, tax rates, and GST treatment on delivery charges.
