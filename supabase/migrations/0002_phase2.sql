-- Ganpati Sales - Phase 2 Schema & Row-Level Security
-- Run this AFTER 0001_phase1.sql in Supabase SQL Editor.

-- 1) Bulk price tiers (per product)
create table if not exists public.bulk_price_tiers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  min_qty integer not null check (min_qty >= 2),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  created_at timestamptz not null default now(),
  unique (product_id, min_qty)
);

create index if not exists bulk_price_tiers_product_idx
  on public.bulk_price_tiers (product_id);

alter table public.bulk_price_tiers enable row level security;

create policy "Anyone can view bulk tiers for active products"
  on public.bulk_price_tiers for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.products p
      where p.id = product_id and p.is_active = true
    )
  );

create policy "Admins can insert bulk tiers"
  on public.bulk_price_tiers for insert
  with check (public.is_admin());

create policy "Admins can update bulk tiers"
  on public.bulk_price_tiers for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete bulk tiers"
  on public.bulk_price_tiers for delete
  using (public.is_admin());

-- 2) Editable store information pages (contact, privacy, terms, shipping, returns)
create table if not exists public.store_pages (
  slug text primary key check (slug in ('contact', 'privacy', 'terms', 'shipping', 'returns')),
  title text not null,
  body text not null default '',
  updated_at timestamptz not null default now()
);

drop trigger if exists store_pages_set_updated_at on public.store_pages;
create trigger store_pages_set_updated_at
  before update on public.store_pages
  for each row execute function public.set_updated_at();

alter table public.store_pages enable row level security;

create policy "Anyone can view store pages"
  on public.store_pages for select
  using (true);

create policy "Admins can insert store pages"
  on public.store_pages for insert
  with check (public.is_admin());

create policy "Admins can update store pages"
  on public.store_pages for update
  using (public.is_admin())
  with check (public.is_admin());

-- Seed default starter pages (safe to re-run)
insert into public.store_pages (slug, title, body)
values
  (
    'contact',
    'Contact Us',
    E'Ganpati Sales — Hardware & Electrical\n\nShop Pincode: 493445 (Chhattisgarh)\n\nEdit this page in Admin -> Pages to add your shop address, phone number, WhatsApp number, email, and opening hours.'
  ),
  (
    'privacy',
    'Privacy Policy',
    E'We collect only the details needed to sign you in (email OTP), check delivery availability (pincode), and fulfil your orders or quote requests.\n\nWe never store card details on our servers. Online payments are handled securely by Razorpay.\n\nEdit this page in Admin -> Pages to add your full shop privacy details.'
  ),
  (
    'terms',
    'Terms & Conditions',
    E'All orders are subject to stock availability and Chhattisgarh delivery confirmation.\n\nFor items marked "Confirm piece or pack", please verify the unit quantity before placing your order.\n\nEdit this page in Admin -> Pages to add your complete terms.'
  ),
  (
    'shipping',
    'Shipping & Delivery',
    E'We dispatch from pincode 493445 and deliver across Chhattisgarh.\n\nIf a delivery charge rule does not apply automatically to your pincode or order size, you can send a delivery quote request and we will confirm the charge before you pay.\n\nEdit this page in Admin -> Pages to add dispatch timelines and delivery details.'
  ),
  (
    'returns',
    'Returns & Refunds',
    E'Customers can request a cancellation or return from their account order page.\n\nReturns are checked and confirmed by our staff before stock is restocked and a refund is recorded.\n\nEdit this page in Admin -> Pages to add your return window and refund timeline.'
  )
on conflict (slug) do nothing;
