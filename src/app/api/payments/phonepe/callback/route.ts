import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyPhonePeWebhookAuth } from "@/lib/phonepe";

export async function POST(request: Request) {
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server key is missing." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization");
  if (!verifyPhonePeWebhookAuth(authHeader)) {
    return NextResponse.json(
      { error: "Invalid PhonePe webhook authorization." },
      { status: 401 }
    );
  }

  let body: {
    event?: string;
    payload?: {
      orderId?: string;
      merchantOrderId?: string;
      state?: string;
      paymentDetails?: Array<{ transactionId?: string; state?: string }>;
    };
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const merchantOrderId = body.payload?.merchantOrderId;
  const state = String(body.payload?.state ?? "").toUpperCase();
  const event = String(body.event ?? "").toLowerCase();
  const transactionId =
    body.payload?.paymentDetails?.find((d) => d.state === "COMPLETED")
      ?.transactionId ??
    body.payload?.paymentDetails?.[0]?.transactionId ??
    body.payload?.orderId ??
    null;

  if (!merchantOrderId) {
    return NextResponse.json(
      { error: "Missing merchantOrderId." },
      { status: 400 }
    );
  }

  const { data: order } = await admin
    .from("orders")
    .select("id, payment_status, order_status, stock_reserved, admin_notes")
    .eq("phonepe_merchant_transaction_id", merchantOrderId)
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ ok: true });
  }

  if (state === "COMPLETED" || event === "checkout.order.completed") {
    if (order.payment_status !== "paid") {
      const nextStatus =
        order.order_status === "pending_payment" ||
        order.order_status === "payment_failed"
          ? "confirmed"
          : order.order_status;

      const stockWarning = !order.stock_reserved
        ? "WARNING: Late PhonePe payment received after stock was released. Verify stock before shipping."
        : null;

      await admin
        .from("orders")
        .update({
          payment_status: "paid",
          order_status: nextStatus,
          phonepe_transaction_id: transactionId,
          paid_at: new Date().toISOString(),
          ...(stockWarning
            ? {
                admin_notes: order.admin_notes
                  ? `${order.admin_notes}\n${stockWarning}`
                  : stockWarning,
              }
            : {}),
        })
        .eq("id", order.id);
    }
  } else if (
    (state === "FAILED" || event === "checkout.order.failed") &&
    order.payment_status !== "paid" &&
    order.order_status === "pending_payment"
  ) {
    await admin.rpc("release_order_stock", { p_order_id: order.id });
    await admin
      .from("orders")
      .update({
        payment_status: "failed",
        order_status: "payment_failed",
      })
      .eq("id", order.id);
  }

  return NextResponse.json({ ok: true });
}
