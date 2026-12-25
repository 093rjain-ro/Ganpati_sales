import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/products";
import { verifyRazorpayPaymentSignature } from "@/lib/razorpay";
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
  const allowed = await checkRateLimit(`rzp_verify:${user.id}:${ip}`, 15, 600);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many payment verification attempts." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  const razorpayOrderId = String(body.razorpay_order_id ?? "").trim();
  const razorpayPaymentId = String(body.razorpay_payment_id ?? "").trim();
  const razorpaySignature = String(body.razorpay_signature ?? "").trim();

  if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return NextResponse.json(
      { error: "Missing Razorpay payment confirmation fields." },
      { status: 400 }
    );
  }

  const { data: order, error: fetchErr } = await admin
    .from("orders")
    .select("id, user_id, order_status, payment_status, razorpay_order_id")
    .eq("id", orderId)
    .maybeSingle();

  if (fetchErr || !order || order.user_id !== user.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (order.razorpay_order_id !== razorpayOrderId) {
    return NextResponse.json(
      { error: "Payment order ID does not match this order." },
      { status: 400 }
    );
  }

  const valid = verifyRazorpayPaymentSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  if (!valid) {
    return NextResponse.json(
      { error: "Payment signature check failed. Do not retry until support checks." },
      { status: 400 }
    );
  }

  // Idempotent update: if already paid, just return ok
  if (order.payment_status === "paid") {
    return NextResponse.json({ ok: true, alreadyPaid: true });
  }

  const nextOrderStatus =
    order.order_status === "pending_payment" || order.order_status === "payment_failed"
      ? "confirmed"
      : order.order_status;

  const { error: updErr } = await admin
    .from("orders")
    .update({
      payment_status: "paid",
      order_status: nextOrderStatus,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature,
      paid_at: new Date().toISOString(),
    })
    .eq("id", order.id);

  if (updErr) {
    return NextResponse.json(
      { error: "Payment verified, but order update failed. Please contact support." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, orderStatus: nextOrderStatus });
}
