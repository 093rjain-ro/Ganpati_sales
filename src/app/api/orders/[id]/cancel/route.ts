import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/products";
import { canCustomerCancel, type OrderStatus } from "@/lib/orders";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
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
  const allowed = await checkRateLimit(`order_cancel:${user.id}:${ip}`, 10, 600);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many cancel requests. Please wait a few minutes." },
      { status: 429 }
    );
  }

  const { id } = await params;
  let reason = "";
  try {
    const body = await request.json();
    reason = String(body.reason ?? "").trim().slice(0, 500);
  } catch {
    reason = "";
  }

  const { data: order, error: fetchErr } = await admin
    .from("orders")
    .select("id, user_id, order_status, payment_status, total_amount, refund_status")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !order || order.user_id !== user.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (!canCustomerCancel(order.order_status as OrderStatus)) {
    return NextResponse.json(
      {
        error:
          "This order can no longer be cancelled online. Please contact the shop for help.",
      },
      { status: 409 }
    );
  }

  // Release reserved stock atomically before marking cancelled
  await admin.rpc("release_order_stock", { p_order_id: order.id });

  const needsRefund = order.payment_status === "paid";

  const { error: updErr } = await admin
    .from("orders")
    .update({
      order_status: "cancelled",
      cancel_reason: reason || "Cancelled by customer",
      cancelled_at: new Date().toISOString(),
      ...(needsRefund && order.refund_status === "none"
        ? { refund_status: "pending", refund_amount: order.total_amount }
        : {}),
    })
    .eq("id", order.id);

  if (updErr) {
    return NextResponse.json(
      { error: "Could not cancel order right now. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    stockReleased: true,
    refundPending: needsRefund,
  });
}
