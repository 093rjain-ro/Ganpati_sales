import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ALL_ORDER_STATUSES, type OrderStatus } from "@/lib/orders";
import { roundCurrency } from "@/lib/pricing";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server key is missing. Add SUPABASE_SECRET_KEY in .env.local." },
      { status: 503 }
    );
  }

  const { id } = await params;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { data: order, error: fetchErr } = await admin
    .from("orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr || !order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const action = String(body.action ?? "").trim();

  // Dedicated action: confirm return received & restock atomically
  if (action === "restock_return") {
    const { data: restocked, error: rpcErr } = await admin.rpc(
      "restock_returned_order",
      { p_order_id: order.id }
    );
    if (rpcErr) {
      return NextResponse.json(
        { error: rpcErr.message || "Approve the return before restocking." },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, restocked: Boolean(restocked) });
  }

  const updates: Record<string, unknown> = {};

  if (body.order_status !== undefined) {
    const nextStatus = String(body.order_status).trim() as OrderStatus;
    if (!ALL_ORDER_STATUSES.includes(nextStatus)) {
      return NextResponse.json({ error: "Invalid order status." }, { status: 400 });
    }
    updates.order_status = nextStatus;

    if (nextStatus === "cancelled" && order.order_status !== "cancelled") {
      await admin.rpc("release_order_stock", { p_order_id: order.id });
      updates.cancelled_at = new Date().toISOString();
      if (body.cancel_reason !== undefined) {
        updates.cancel_reason =
          String(body.cancel_reason ?? "").trim().slice(0, 500) ||
          "Cancelled by admin";
      } else if (!order.cancel_reason) {
        updates.cancel_reason = "Cancelled by admin";
      }
      if (order.payment_status === "paid" && order.refund_status === "none") {
        updates.refund_status = "pending";
        updates.refund_amount = order.total_amount;
      }
    }
  }

  if (body.payment_status !== undefined) {
    const ps = String(body.payment_status).trim();
    if (!["pending", "paid", "failed", "refunded"].includes(ps)) {
      return NextResponse.json({ error: "Invalid payment status." }, { status: 400 });
    }
    updates.payment_status = ps;
    if (ps === "paid" && !order.paid_at) {
      updates.paid_at = new Date().toISOString();
    }
  }

  if (body.return_status !== undefined) {
    const rs = String(body.return_status).trim();
    if (!["none", "requested", "approved", "rejected"].includes(rs)) {
      return NextResponse.json(
        { error: "Use the Restock button after approving a return." },
        { status: 400 }
      );
    }
    updates.return_status = rs;
    if (rs === "approved" || rs === "rejected") {
      updates.return_resolved_at = new Date().toISOString();
    }
  }

  if (body.refund_status !== undefined) {
    const rfs = String(body.refund_status).trim();
    if (!["none", "pending", "processed"].includes(rfs)) {
      return NextResponse.json({ error: "Invalid refund status." }, { status: 400 });
    }
    updates.refund_status = rfs;
    if (rfs === "processed") {
      updates.refunded_at = new Date().toISOString();
      updates.payment_status = "refunded";
    }
  }

  if (body.refund_amount !== undefined) {
    const amt = Number(body.refund_amount);
    if (!Number.isFinite(amt) || amt < 0 || amt > Number(order.total_amount)) {
      return NextResponse.json(
        { error: "Refund amount must be between 0 and the order total." },
        { status: 400 }
      );
    }
    updates.refund_amount = roundCurrency(amt);
  }

  if (body.refund_reference !== undefined) {
    updates.refund_reference =
      String(body.refund_reference ?? "").trim().slice(0, 120) || null;
  }

  if (body.refund_notes !== undefined) {
    updates.refund_notes =
      String(body.refund_notes ?? "").trim().slice(0, 600) || null;
  }

  if (body.admin_notes !== undefined) {
    updates.admin_notes =
      String(body.admin_notes ?? "").trim().slice(0, 1000) || null;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No changes provided." }, { status: 400 });
  }

  const { data: updated, error: updErr } = await admin
    .from("orders")
    .update(updates)
    .eq("id", order.id)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json(
      { error: "Could not update order. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, order: updated });
}
