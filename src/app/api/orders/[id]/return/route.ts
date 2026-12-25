import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/products";
import {
  canCustomerRequestReturn,
  type OrderStatus,
  type ReturnStatus,
} from "@/lib/orders";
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
  const allowed = await checkRateLimit(`order_return:${user.id}:${ip}`, 10, 600);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many return requests. Please wait a few minutes." },
      { status: 429 }
    );
  }

  const { id } = await params;
  let reason = "";
  try {
    const body = await request.json();
    reason = String(body.reason ?? "").trim().slice(0, 600);
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (reason.length < 5) {
    return NextResponse.json(
      { error: "Please briefly describe why you want to return this order." },
      { status: 400 }
    );
  }

  const { data: order, error: fetchErr } = await admin
    .from("orders")
    .select("id, user_id, order_status, return_status")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !order || order.user_id !== user.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (
    !canCustomerRequestReturn({
      order_status: order.order_status as OrderStatus,
      return_status: order.return_status as ReturnStatus,
    })
  ) {
    return NextResponse.json(
      {
        error:
          order.return_status !== "none"
            ? "A return request already exists for this order."
            : "Returns can only be requested after the order is delivered.",
      },
      { status: 409 }
    );
  }

  // Note: Stock is NOT restocked here; admin must approve and confirm receipt first.
  const { error: updErr } = await admin
    .from("orders")
    .update({
      return_status: "requested",
      return_reason: reason,
      return_requested_at: new Date().toISOString(),
    })
    .eq("id", order.id);

  if (updErr) {
    return NextResponse.json(
      { error: "Could not submit your return request right now." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
