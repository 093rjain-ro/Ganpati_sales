import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/products";
import { normalizeCartInput, priceCartOnServer, roundCurrency } from "@/lib/pricing";
import { calculateDeliveryForServer, isValidPincode } from "@/lib/delivery";
import {
  checkPhonePeOrderStatus,
  createPhonePePayment,
  isPhonePeConfigured,
} from "@/lib/phonepe";
import {
  PHONEPE_EXPIRY_MINUTES,
  reconcileExpiredPhonePeOrders,
} from "@/lib/phonepe-expiry";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { notifyErrorAlert } from "@/lib/alerts";

function mapAtomicError(message: string): string {
  if (message.startsWith("ITEM_UNAVAILABLE:")) {
    const name = message.slice("ITEM_UNAVAILABLE:".length);
    return `${name} is no longer available.`;
  }
  if (message.startsWith("INSUFFICIENT_STOCK:")) {
    const [, name, available, requested] = message.split(":");
    return `Only ${available} left for ${name} (you requested ${requested}).`;
  }
  return "Could not place your order right now. Please try again.";
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not connected yet." },
      { status: 503 }
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server key is missing. Add SUPABASE_SECRET_KEY in .env.local." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in before placing an order." },
      { status: 401 }
    );
  }

  const ip = getClientIp(request);
  const [userOk, ipOk] = await Promise.all([
    checkRateLimit(`checkout_user:${user.id}`, 10, 600),
    checkRateLimit(`checkout_ip:${ip}`, 20, 600),
  ]);
  if (!userOk || !ipOk) {
    return NextResponse.json(
      { error: "Too many checkout attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const cartInput = normalizeCartInput(body.items);
  if (cartInput.length === 0) {
    return NextResponse.json({ error: "Your cart is empty." }, { status: 400 });
  }

  const customerName = String(body.customer_name ?? "").trim().slice(0, 120);
  const customerPhone = String(body.customer_phone ?? "").trim().slice(0, 20);
  const shippingAddress = String(body.shipping_address ?? "").trim().slice(0, 500);
  const shippingPincode = String(body.shipping_pincode ?? "").trim();
  const customerNotes = String(body.customer_notes ?? "").trim().slice(0, 600) || null;
  const paymentMethod = String(body.payment_method ?? "").trim();

  if (!customerName) {
    return NextResponse.json({ error: "Please enter your full name." }, { status: 400 });
  }
  if (!/^[+\d\s-]{8,20}$/.test(customerPhone)) {
    return NextResponse.json(
      { error: "Please enter a valid phone number." },
      { status: 400 }
    );
  }
  if (shippingAddress.length < 8) {
    return NextResponse.json(
      { error: "Please enter a complete delivery address." },
      { status: 400 }
    );
  }
  if (!isValidPincode(shippingPincode)) {
    return NextResponse.json(
      { error: "Enter a valid 6-digit Chhattisgarh pincode." },
      { status: 400 }
    );
  }
  if (paymentMethod !== "cod" && paymentMethod !== "phonepe") {
    return NextResponse.json(
      { error: "Choose Cash on Delivery or Online Payment (PhonePe)." },
      { status: 400 }
    );
  }
  if (paymentMethod === "phonepe" && !isPhonePeConfigured()) {
    return NextResponse.json(
      {
        error:
          "PhonePe online payment is not configured yet. Please choose Cash on Delivery.",
      },
      { status: 503 }
    );
  }

  try {
    // Reconcile expired (>20 min) unpaid PhonePe orders via the Order Status API
    // before checking stock. If PhonePe is unconfigured or errors, stock stays reserved.
    if (isPhonePeConfigured()) {
      await reconcileExpiredPhonePeOrders({
        admin,
        checkStatus: checkPhonePeOrderStatus,
        olderThanMinutes: PHONEPE_EXPIRY_MINUTES,
        limit: 10,
      }).catch(() => {});
    }

    // 1) Recompute all prices & bulk tiers on the server (never trust client totals)
    const priced = await priceCartOnServer(admin, cartInput);
    if (priced.errors.length > 0 || priced.items.length === 0) {
      return NextResponse.json(
        {
          error: priced.errors[0] ?? "Some items in your cart are unavailable.",
          errors: priced.errors,
        },
        { status: 409 }
      );
    }

    // 2) Recompute delivery charge on the server
    const delivery = await calculateDeliveryForServer(
      admin,
      shippingPincode,
      priced.subtotal,
      priced.totalWeightKg
    );

    if (!delivery.serviceable || delivery.needsQuote || delivery.charge === null) {
      return NextResponse.json(
        { error: delivery.reason, needsQuote: true },
        { status: 422 }
      );
    }

    if (paymentMethod === "cod" && !delivery.codAllowed) {
      return NextResponse.json(
        {
          error: `Cash on Delivery is not available for pincode ${shippingPincode}. Please use Online Payment.`,
        },
        { status: 422 }
      );
    }

    const deliveryCharge = roundCurrency(delivery.charge);
    const totalAmount = roundCurrency(priced.subtotal + deliveryCharge);

    // 3) Atomically reserve stock and create order + order_items
    const { data: created, error: rpcError } = await admin.rpc(
      "create_order_atomic",
      {
        p_user_id: user.id,
        p_customer_name: customerName,
        p_customer_email: user.email ?? "",
        p_customer_phone: customerPhone,
        p_shipping_address: shippingAddress,
        p_shipping_pincode: shippingPincode,
        p_delivery_zone: delivery.zone,
        p_delivery_rule_label: delivery.ruleLabel,
        p_subtotal: priced.subtotal,
        p_delivery_charge: deliveryCharge,
        p_total_amount: totalAmount,
        p_total_weight_kg: priced.totalWeightKg,
        p_payment_method: paymentMethod,
        p_customer_notes: customerNotes,
        p_items: priced.items.map((item) => ({
          product_id: item.product_id,
          item_code: item.item_code,
          product_name: item.product_name,
          qty: item.qty,
          base_unit_price: item.base_unit_price,
          unit_price: item.unit_price,
          line_total: item.line_total,
          hsn_code: item.hsn_code ?? "",
          gst_rate: item.gst_rate === null ? "" : String(item.gst_rate),
          weight_kg: String(item.weight_kg),
        })),
      }
    );

    if (rpcError || !created) {
      const msg = rpcError?.message ?? "Order creation failed.";
      const isStockError =
        msg.startsWith("ITEM_UNAVAILABLE:") || msg.startsWith("INSUFFICIENT_STOCK:");
      return NextResponse.json(
        { error: mapAtomicError(msg) },
        { status: isStockError ? 409 : 500 }
      );
    }

    const orderResult = created as {
      id: string;
      order_number: string;
      order_status: string;
      total_amount: number;
    };

    // Save phone/name to profile as convenience (ignore failure)
    await admin
      .from("profiles")
      .update({ full_name: customerName, phone: customerPhone })
      .eq("id", user.id);

    if (paymentMethod === "cod") {
      return NextResponse.json({
        ok: true,
        orderId: orderResult.id,
        orderNumber: orderResult.order_number,
        orderStatus: orderResult.order_status,
        totalAmount,
        paymentMethod: "cod",
      });
    }

    // 4) Initiate PhonePe payment (release reserved stock if initiation fails)
    const amountPaise = Math.round(totalAmount * 100);
    if (amountPaise < 100) {
      await admin.rpc("release_order_stock", { p_order_id: orderResult.id });
      await admin
        .from("orders")
        .update({ order_status: "cancelled", cancel_reason: "Order total below minimum online payment (₹1)." })
        .eq("id", orderResult.id);
      return NextResponse.json(
        { error: "Minimum online payment amount is ₹1. Please use Cash on Delivery." },
        { status: 400 }
      );
    }

    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL ||
      new URL(request.url).origin
    ).replace(/\/+$/, "");
    const merchantOrderId = `GS${Date.now()}${Math.floor(Math.random() * 1000)}`
      .slice(0, 35);

    try {
      const ppOrder = await createPhonePePayment({
        merchantOrderId,
        amountPaise,
        message: `Order ${orderResult.order_number} · Ganpati Sales`,
        redirectUrl: `${appUrl}/orders/${orderResult.id}?payment=phonepe`,
      });

      const { error: updErr } = await admin
        .from("orders")
        .update({
          phonepe_merchant_transaction_id: merchantOrderId,
          phonepe_transaction_id: ppOrder.orderId,
        })
        .eq("id", orderResult.id);

      if (updErr) {
        throw updErr;
      }

      return NextResponse.json({
        ok: true,
        orderId: orderResult.id,
        orderNumber: orderResult.order_number,
        orderStatus: orderResult.order_status,
        totalAmount,
        paymentMethod: "phonepe",
        redirectUrl: ppOrder.redirectUrl,
      });
    } catch (err) {
      await notifyErrorAlert({
        context: "checkout.phonepe_init",
        error: err,
        metadata: { orderId: orderResult.id, orderNumber: orderResult.order_number },
      });
      await admin.rpc("release_order_stock", { p_order_id: orderResult.id });
      await admin
        .from("orders")
        .update({
          order_status: "payment_failed",
          payment_status: "failed",
          cancel_reason: "Could not start PhonePe payment session.",
        })
        .eq("id", orderResult.id);

      return NextResponse.json(
        {
          error:
            "Could not start PhonePe payment right now. Stock was released — please try again or choose Cash on Delivery.",
        },
        { status: 502 }
      );
    }
  } catch (err) {
    await notifyErrorAlert({
      context: "checkout.unhandled",
      error: err,
      metadata: { userId: user.id, paymentMethod },
    });
    return NextResponse.json(
      { error: "Could not complete checkout right now. Please try again." },
      { status: 500 }
    );
  }
}
