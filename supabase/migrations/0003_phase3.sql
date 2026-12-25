-- Ganpati Sales - Phase 3 Schema, RLS & Atomic Stock RPCs
-- Run this AFTER 0001_phase1.sql and 0002_phase2.sql in Supabase SQL Editor.

-- 1) Add optional weight_kg to products for weight-based delivery rules
alter table public.products
  add column if not exists weight_kg numeric(10, 3) not null default 0
  check (weight_kg >= 0);

-- 2) Editable Chhattisgarh serviceable pincode list
create table if not exists public.delivery_pincodes (
  pincode text primary key check (pincode ~ '^\d{6}$'),
  area_name text not null default '',
  zone text not null default 'state',
  is_serviceable boolean not null default true,
  cod_allowed boolean not null default true,
  updated_at timestamptz not null default now()
);

drop trigger if exists delivery_pincodes_set_updated_at on public.delivery_pincodes;
create trigger delivery_pincodes_set_updated_at
  before update on public.delivery_pincodes
  for each row execute function public.set_updated_at();

alter table public.delivery_pincodes enable row level security;

create policy "Anyone can view delivery pincodes"
  on public.delivery_pincodes for select
  using (true);

create policy "Admins can insert delivery pincodes"
  on public.delivery_pincodes for insert
  with check (public.is_admin());

create policy "Admins can update delivery pincodes"
  on public.delivery_pincodes for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete delivery pincodes"
  on public.delivery_pincodes for delete
  using (public.is_admin());

-- Seed shop origin pincode (safe to re-run)
insert into public.delivery_pincodes (pincode, area_name, zone, is_serviceable, cod_allowed)
values ('493445', 'Local (Origin)', 'local', true, true)
on conflict (pincode) do nothing;

-- 3) Delivery charge rules (flat / zone / weight / free_above)
create table if not exists public.delivery_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  rule_type text not null check (rule_type in ('flat', 'zone', 'weight', 'free_above')),
  zone text,
  min_weight_kg numeric(10, 3) check (min_weight_kg is null or min_weight_kg >= 0),
  max_weight_kg numeric(10, 3) check (max_weight_kg is null or max_weight_kg >= 0),
  min_order_amount numeric(12, 2) check (min_order_amount is null or min_order_amount >= 0),
  charge numeric(12, 2) not null default 0 check (charge >= 0),
  priority integer not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists delivery_rules_set_updated_at on public.delivery_rules;
create trigger delivery_rules_set_updated_at
  before update on public.delivery_rules
  for each row execute function public.set_updated_at();

alter table public.delivery_rules enable row level security;

create policy "Anyone can view delivery rules"
  on public.delivery_rules for select
  using (true);

create policy "Admins can insert delivery rules"
  on public.delivery_rules for insert
  with check (public.is_admin());

create policy "Admins can update delivery rules"
  on public.delivery_rules for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Admins can delete delivery rules"
  on public.delivery_rules for delete
  using (public.is_admin());

-- 4) Delivery quote requests (when pincode or order needs a manual quote)
create table if not exists public.delivery_quote_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  customer_name text not null,
  phone text not null,
  email text,
  pincode text not null check (pincode ~ '^\d{6}$'),
  address text,
  items_summary jsonb not null default '[]'::jsonb,
  subtotal_estimate numeric(12, 2) not null default 0 check (subtotal_estimate >= 0),
  notes text,
  status text not null default 'open' check (status in ('open', 'quoted', 'closed')),
  quoted_charge numeric(12, 2) check (quoted_charge is null or quoted_charge >= 0),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists delivery_quote_requests_status_idx
  on public.delivery_quote_requests (status, created_at desc);

drop trigger if exists delivery_quote_requests_set_updated_at on public.delivery_quote_requests;
create trigger delivery_quote_requests_set_updated_at
  before update on public.delivery_quote_requests
  for each row execute function public.set_updated_at();

alter table public.delivery_quote_requests enable row level security;

create policy "Users can view own delivery quotes"
  on public.delivery_quote_requests for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Admins can update delivery quotes"
  on public.delivery_quote_requests for update
  using (public.is_admin())
  with check (public.is_admin());

-- Note: inserts happen via server API route using service_role with rate limiting.

-- 5) Orders
create sequence if not exists public.order_number_seq start 1001;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique default ('GS-' || lpad(nextval('public.order_number_seq')::text, 5, '0')),
  user_id uuid not null references auth.users (id) on delete restrict,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  shipping_address text not null,
  shipping_pincode text not null check (shipping_pincode ~ '^\d{6}$'),
  delivery_zone text,
  delivery_rule_label text,
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  delivery_charge numeric(12, 2) not null default 0 check (delivery_charge >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  total_weight_kg numeric(10, 3) not null default 0 check (total_weight_kg >= 0),
  payment_method text not null check (payment_method in ('razorpay', 'cod')),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  order_status text not null default 'pending_payment' check (
    order_status in ('pending_payment', 'placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'payment_failed')
  ),
  stock_reserved boolean not null default false,
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  razorpay_signature text,
  paid_at timestamptz,
  cancel_reason text,
  cancelled_at timestamptz,
  return_status text not null default 'none' check (return_status in ('none', 'requested', 'approved', 'rejected', 'restocked')),
  return_reason text,
  return_requested_at timestamptz,
  return_resolved_at timestamptz,
  restocked boolean not null default false,
  restocked_at timestamptz,
  refund_status text not null default 'none' check (refund_status in ('none', 'pending', 'processed')),
  refund_amount numeric(12, 2) not null default 0 check (refund_amount >= 0),
  refund_reference text,
  refund_notes text,
  refunded_at timestamptz,
  customer_notes text,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
create index if not exists orders_status_idx on public.orders (order_status, created_at desc);
create index if not exists orders_return_status_idx on public.orders (return_status) where return_status <> 'none';

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

alter table public.orders enable row level security;

create policy "Customers view own orders"
  on public.orders for select
  using (auth.uid() = user_id or public.is_admin());

create policy "Admins can update orders"
  on public.orders for update
  using (public.is_admin())
  with check (public.is_admin());

-- All order creation and customer cancel/return mutations go through server API + service_role RPCs.

-- 6) Order Items (immutable price snapshot at checkout)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  item_code text not null,
  product_name text not null,
  qty integer not null check (qty >= 1),
  base_unit_price numeric(12, 2) not null check (base_unit_price >= 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  line_total numeric(12, 2) not null check (line_total >= 0),
  hsn_code text,
  gst_rate numeric(5, 2),
  weight_kg numeric(10, 3) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists order_items_order_idx on public.order_items (order_id);

alter table public.order_items enable row level security;

create policy "Customers view own order items"
  on public.order_items for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.orders o
      where o.id = order_id and o.user_id = auth.uid()
    )
  );

-- 7) Atomic RPC: reserve stock & create order in one transaction (service_role ONLY)
create or replace function public.create_order_atomic(
  p_user_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_shipping_address text,
  p_shipping_pincode text,
  p_delivery_zone text,
  p_delivery_rule_label text,
  p_subtotal numeric,
  p_delivery_charge numeric,
  p_total_amount numeric,
  p_total_weight_kg numeric,
  p_payment_method text,
  p_customer_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_product_id uuid;
  v_qty integer;
  v_product record;
  v_order public.orders;
  v_order_status text;
begin
  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty.';
  end if;

  if p_payment_method not in ('razorpay', 'cod') then
    raise exception 'Invalid payment method.';
  end if;

  -- Lock & verify stock for each item in deterministic order to avoid deadlocks
  for v_item in
    select value
    from jsonb_array_elements(p_items) as t(value)
    order by (value->>'product_id')
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_qty := (v_item->>'qty')::integer;

    if v_qty is null or v_qty < 1 then
      raise exception 'Invalid quantity for item.';
    end if;

    select id, item_code, name, stock_qty, is_active
      into v_product
    from public.products
    where id = v_product_id
    for update;

    if not found or not v_product.is_active then
      raise exception 'ITEM_UNAVAILABLE:%', coalesce(v_item->>'product_name', v_product_id::text);
    end if;

    if v_product.stock_qty < v_qty then
      raise exception 'INSUFFICIENT_STOCK:%:%:%', v_product.name, v_product.stock_qty, v_qty;
    end if;

    update public.products
    set stock_qty = stock_qty - v_qty
    where id = v_product_id;
  end loop;

  v_order_status := case
    when p_payment_method = 'cod' then 'placed'
    else 'pending_payment'
  end;

  insert into public.orders (
    user_id,
    customer_name,
    customer_email,
    customer_phone,
    shipping_address,
    shipping_pincode,
    delivery_zone,
    delivery_rule_label,
    subtotal,
    delivery_charge,
    total_amount,
    total_weight_kg,
    payment_method,
    payment_status,
    order_status,
    stock_reserved,
    customer_notes
  ) values (
    p_user_id,
    p_customer_name,
    p_customer_email,
    p_customer_phone,
    p_shipping_address,
    p_shipping_pincode,
    p_delivery_zone,
    p_delivery_rule_label,
    p_subtotal,
    p_delivery_charge,
    p_total_amount,
    p_total_weight_kg,
    p_payment_method,
    'pending',
    v_order_status,
    true,
    p_customer_notes
  )
  returning * into v_order;

  insert into public.order_items (
    order_id,
    product_id,
    item_code,
    product_name,
    qty,
    base_unit_price,
    unit_price,
    line_total,
    hsn_code,
    gst_rate,
    weight_kg
  )
  select
    v_order.id,
    (value->>'product_id')::uuid,
    value->>'item_code',
    value->>'product_name',
    (value->>'qty')::integer,
    (value->>'base_unit_price')::numeric(12, 2),
    (value->>'unit_price')::numeric(12, 2),
    (value->>'line_total')::numeric(12, 2),
    nullif(value->>'hsn_code', ''),
    nullif(value->>'gst_rate', '')::numeric(5, 2),
    coalesce(nullif(value->>'weight_kg', '')::numeric(10, 3), 0)
  from jsonb_array_elements(p_items) as t(value);

  return jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'total_amount', v_order.total_amount
  );
end;
$$;

revoke all on function public.create_order_atomic(uuid, text, text, text, text, text, text, text, numeric, numeric, numeric, numeric, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_order_atomic(uuid, text, text, text, text, text, text, text, numeric, numeric, numeric, numeric, text, text, jsonb) to service_role;

-- 8) Atomic RPC: release reserved stock on cancel / failed payment (idempotent, service_role ONLY)
create or replace function public.release_order_stock(
  p_order_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_item record;
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    return false;
  end if;

  if not v_order.stock_reserved then
    return false;
  end if;

  for v_item in
    select product_id, qty
    from public.order_items
    where order_id = p_order_id
      and product_id is not null
  loop
    update public.products
    set stock_qty = stock_qty + v_item.qty
    where id = v_item.product_id;
  end loop;

  update public.orders
  set stock_reserved = false
  where id = p_order_id;

  return true;
end;
$$;

revoke all on function public.release_order_stock(uuid) from public, anon, authenticated;
grant execute on function public.release_order_stock(uuid) to service_role;

-- 9) Atomic RPC: restock returned order ONLY after admin confirmation (idempotent, service_role ONLY)
create or replace function public.restock_returned_order(
  p_order_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders;
  v_item record;
begin
  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found.';
  end if;

  if v_order.restocked then
    return false;
  end if;

  if v_order.return_status <> 'approved' then
    raise exception 'Return must be approved before restocking.';
  end if;

  for v_item in
    select product_id, qty
    from public.order_items
    where order_id = p_order_id
      and product_id is not null
  loop
    update public.products
    set stock_qty = stock_qty + v_item.qty
    where id = v_item.product_id;
  end loop;

  update public.orders
  set
    restocked = true,
    restocked_at = now(),
    return_status = 'restocked',
    return_resolved_at = coalesce(return_resolved_at, now())
  where id = p_order_id;

  return true;
end;
$$;

revoke all on function public.restock_returned_order(uuid) from public, anon, authenticated;
grant execute on function public.restock_returned_order(uuid) to service_role;
