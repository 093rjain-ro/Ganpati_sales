-- Ganpati Sales - Switch payment gateway from Razorpay to PhonePe
-- Run this in Supabase SQL Editor after 0003_phase3.sql.

alter table public.orders
  drop constraint if exists orders_payment_method_check;

alter table public.orders
  add constraint orders_payment_method_check
  check (payment_method in ('phonepe', 'cod'));

alter table public.orders
  add column if not exists phonepe_merchant_transaction_id text unique,
  add column if not exists phonepe_transaction_id text unique;
