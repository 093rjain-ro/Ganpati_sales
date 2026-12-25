-- Ganpati Sales - Pre-Phase 4 Security Fixes
-- Run this in Supabase SQL Editor after 0003_phase3.sql and 0003b_phonepe.sql.

-- 1) Harden profiles role protection (defense-in-depth: trigger + RLS WITH CHECK)
create or replace function public.prevent_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_jwt_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  if new.role is distinct from old.role then
    -- Allow only database owner / SQL editor (no JWT) or service_role or existing admin
    if v_jwt_role in ('anon', 'authenticated') and not public.is_admin() then
      raise exception 'Only an admin can change user role.';
    end if;
    -- Extra guard if auth.uid() is set to a non-admin
    if auth.uid() is not null and v_jwt_role <> 'service_role' and not public.is_admin() then
      raise exception 'Only an admin can change user role.';
    end if;
  end if;
  return new;
end;
$$;

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

-- 2) Fix create_order_atomic to accept 'phonepe' (was still 'razorpay'),
--    validate non-negative totals, and strictly lock execute to service_role.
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

  if p_payment_method not in ('phonepe', 'cod') then
    raise exception 'Invalid payment method.';
  end if;

  if p_subtotal < 0 or p_delivery_charge < 0 or p_total_amount < 0
     or round(p_subtotal + p_delivery_charge, 2) <> round(p_total_amount, 2) then
    raise exception 'Invalid order totals.';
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

-- Re-assert strict execute permissions on all 3 stock/order RPCs
revoke all on function public.create_order_atomic(uuid, text, text, text, text, text, text, text, numeric, numeric, numeric, numeric, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_order_atomic(uuid, text, text, text, text, text, text, text, numeric, numeric, numeric, numeric, text, text, jsonb) to service_role;

revoke all on function public.release_order_stock(uuid) from public, anon, authenticated;
grant execute on function public.release_order_stock(uuid) to service_role;

revoke all on function public.restock_returned_order(uuid) from public, anon, authenticated;
grant execute on function public.restock_returned_order(uuid) to service_role;

-- 3) Atomic expiry for unpaid PhonePe orders (never releases stock twice).
--    Uses FOR UPDATE SKIP LOCKED + release_order_stock's stock_reserved guard.
create or replace function public.expire_unpaid_orders(
  p_older_than_minutes integer default 25
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_released boolean;
  v_count integer := 0;
  v_cutoff timestamptz := now() - make_interval(mins => greatest(5, coalesce(p_older_than_minutes, 25)));
begin
  for v_order in
    select id
    from public.orders
    where payment_method = 'phonepe'
      and payment_status = 'pending'
      and order_status = 'pending_payment'
      and stock_reserved = true
      and created_at < v_cutoff
    for update skip locked
  loop
    v_released := public.release_order_stock(v_order.id);
    if v_released then
      update public.orders
      set
        order_status = 'payment_failed',
        payment_status = 'failed',
        cancel_reason = coalesce(cancel_reason, 'Payment expired (not completed in time). Stock released.')
      where id = v_order.id;
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.expire_unpaid_orders(integer) from public, anon, authenticated;
grant execute on function public.expire_unpaid_orders(integer) to service_role;
