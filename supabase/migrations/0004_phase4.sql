-- Ganpati Sales - Phase 4 Schema Extensions (Bulk & Delivery Quote Requests)
-- Run this AFTER 0003c_security_fixes.sql in Supabase SQL Editor.

alter table public.delivery_quote_requests
  add column if not exists quote_type text not null default 'delivery'
    check (quote_type in ('delivery', 'bulk')),
  add column if not exists requested_items_text text,
  add column if not exists quoted_total numeric(12, 2)
    check (quoted_total is null or quoted_total >= 0);

create index if not exists delivery_quote_requests_type_idx
  on public.delivery_quote_requests (quote_type, status, created_at desc);

create index if not exists delivery_quote_requests_user_idx
  on public.delivery_quote_requests (user_id, created_at desc);
