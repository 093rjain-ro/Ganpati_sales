import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

export async function POST(request: Request) {
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server key is missing." },
      { status: 503 }
    );
  }

  const signature = request.headers.get("x-razorpay-signature");
  const rawBody = await request.text();

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json(
      { error: "Invalid webhook signature." },
      { status: 401 }
    );
  }

  let payload: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string } };
      order?: { entity?: { id?: string } };
      refund?: { entity?: { id?: string; payment_id?: string; amount?: number } };
    };
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const event = payload.event ?? "";

  try {
    if (event === "payment.captured" || event === "order.paid") {
      const rpOrderId =
        payload.payload?.payment?.entity?.order_id ??
        payload.payload?.order?.entity?.id;
      const rpPaymentId = payload.payload?.payment?.entity?.id ?? null;

      if (rpOrderId) {
        const { data: order } = await admin
          .from("orders")
          .select("id, payment_status, order_status")
          .eq("razorpay_order_id", rpOrderId)
          .maybeSingle();

        if (order && order.payment_status !== "paid") {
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
              razorpay_payment_id: rpPaymentId,
              paid_at: new Date().toISOString(),
            })
            .eq("id", order.id);
        }
      }
    } else if (event === "payment.failed") {
      const rpOrderId = payload.payload?.payment?.entity?.order_id;
      if (rpOrderId) {
        const { data: order } = await admin
          .from("orders")
          .select("id, payment_status, order_status")
          .eq("razorpay_order_id", rpOrderId)
          .maybeSingle();

        if (
          order &&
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
      }
    } else if (event === "refund.processed") {
      const rpPaymentId = payload.payload?.refund?.entity?.payment_id;
      const refundId = payload.payload?.refund?.entity?.id ?? null;
      const refundPaise = Number(payload.payload?.refund?.entity?.amount ?? 0);

      if (rpPaymentId) {
        const { data: order } = await admin
          .from("orders")
          .select("id, refund_amount")
          .eq("razorpay_payment_id", rpPaymentId)
          .maybeSingle();

        if (order) {
          await admin
            .from("orders")
            .update({
              refund_status: "processed",
              payment_status: "refunded",
              refund_amount:
                refundPaise > 0 ? refundPaise / 100 : order.refund_amount,
              refund_reference: refundId,
              refunded_at: new Date().toISOString(),
            })
            .eq("id", order.id);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
