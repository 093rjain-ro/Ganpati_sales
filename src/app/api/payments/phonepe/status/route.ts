import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/products";
import { checkPhonePeOrderStatus } from "@/lib/phonepe";
import { appendLatePaymentNote } from "@/lib/phonepe-expiry";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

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
      { error: "Server key is missing." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }

  const ip = getClientIp(request);
  const allowed = await checkRateLimit(`phonepe_status:${user.id}:${ip}`, 20, 600);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many payment status checks." },
      { status: 429 }
    );
  }

  let body: { orderId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) {
    return NextResponse.json({ error: "Missing orderId." }, { status: 400 });
  }

  const { data: order, error: fetchErr } = await admin
    .from("orders")
    .select(
      "id, user_id, order_status, payment_status, stock_reserved, admin_notes, phonepe_merchant_transaction_id"
    )
    .eq("id", orderId)
    .maybeSingle();

  if (fetchErr || !order || order.user_id !== user.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (order.payment_status === "paid") {
    return NextResponse.json({
      ok: true,
      paymentStatus: "paid",
      orderStatus: order.order_status,
    });
  }

  if (!order.phonepe_merchant_transaction_id) {
    return NextResponse.json(
      { error: "No PhonePe order found for this order." },
      { status: 400 }
    );
  }

  try {
    const status = await checkPhonePeOrderStatus(
      order.phonepe_merchant_transaction_id
    );

    if (status.state === "COMPLETED") {
      const nextStatus =
        order.order_status === "pending_payment" ||
        order.order_status === "payment_failed"
          ? "confirmed"
          : order.order_status;

      await admin
        .from("orders")
        .update({
          payment_status: "paid",
          order_status: nextStatus,
          phonepe_transaction_id: status.transactionId,
          paid_at: new Date().toISOString(),
          ...(!order.stock_reserved
            ? { admin_notes: appendLatePaymentNote(order.admin_notes) }
            : {}),
        })
        .eq("id", order.id);

      return NextResponse.json({
        ok: true,
        paymentStatus: "paid",
        orderStatus: nextStatus,
        state: status.state,
      });
    }

    if (status.state === "FAILED" && order.order_status === "pending_payment") {
      await admin.rpc("release_order_stock", { p_order_id: order.id });
      await admin
        .from("orders")
        .update({
          payment_status: "failed",
          order_status: "payment_failed",
        })
        .eq("id", order.id);

      return NextResponse.json({
        ok: true,
        paymentStatus: "failed",
        orderStatus: "payment_failed",
        state: status.state,
      });
    }

    return NextResponse.json({
      ok: true,
      paymentStatus: order.payment_status,
      orderStatus: order.order_status,
      state: status.state,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not check PhonePe payment status right now." },
      { status: 502 }
    );
  }
}
