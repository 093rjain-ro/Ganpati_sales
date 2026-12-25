import type { SupabaseClient } from "@supabase/supabase-js";

export const PHONEPE_EXPIRY_MINUTES = 20;
export const LATE_PAYMENT_FLAG = "PAID_AFTER_STOCK_RELEASED";

export type PhonePeExpiryCandidate = {
  id: string;
  order_number?: string;
  phonepe_merchant_transaction_id: string | null;
  payment_status: string;
  order_status: string;
  stock_reserved: boolean;
  admin_notes: string | null;
};

export type PhonePeStatusResponse = {
  state: "COMPLETED" | "FAILED" | "PENDING" | string;
  transactionId: string | null;
};

export type PhonePeOrderStore = {
  markPaid: (
    orderId: string,
    patch: {
      payment_status: "paid";
      order_status: string;
      phonepe_transaction_id: string | null;
      paid_at: string;
      admin_notes?: string;
    }
  ) => Promise<void>;
  releaseStock: (orderId: string) => Promise<boolean>;
  markFailed: (
    orderId: string,
    patch: {
      payment_status: "failed";
      order_status: "payment_failed";
      cancel_reason: string;
    }
  ) => Promise<void>;
};

export type ReconcileOrderResult =
  | { outcome: "marked_paid"; orderId: string }
  | { outcome: "marked_paid_late_flagged"; orderId: string }
  | { outcome: "released_failed"; orderId: string; stockReleased: boolean }
  | { outcome: "kept_pending"; orderId: string; state: string }
  | { outcome: "kept_error"; orderId: string; error: string }
  | { outcome: "skipped"; orderId: string; reason: string };

export function appendLatePaymentNote(existingNotes: string | null): string {
  const note = `[${LATE_PAYMENT_FLAG}] PhonePe payment COMPLETED after reserved stock was already released. Action required: verify stock to fulfill manually or issue a refund.`;
  if (existingNotes && existingNotes.includes(LATE_PAYMENT_FLAG)) {
    return existingNotes;
  }
  return existingNotes ? `${existingNotes}\n${note}` : note;
}

export function isLatePaymentReviewNeeded(order: {
  admin_notes?: string | null;
  payment_status?: string | null;
  stock_reserved?: boolean | null;
  order_status?: string | null;
}): boolean {
  if (order.admin_notes && order.admin_notes.includes(LATE_PAYMENT_FLAG)) {
    return true;
  }
  return (
    order.payment_status === "paid" &&
    order.stock_reserved === false &&
    order.order_status !== "cancelled" &&
    order.order_status !== "delivered"
  );
}

/**
 * Reconciles a single unpaid PhonePe order by ALWAYS calling the Order Status API first.
 * - COMPLETED: marks paid & confirmed (flags admin_notes if stock was already released).
 * - FAILED: releases reserved stock (idempotently) and marks payment_failed.
 * - PENDING / unknown / API error: keeps stock reserved and leaves status unchanged to retry later.
 */
export async function reconcilePhonePeOrder(params: {
  order: PhonePeExpiryCandidate;
  checkStatus: (merchantOrderId: string) => Promise<PhonePeStatusResponse>;
  store: PhonePeOrderStore;
  nowIso?: string;
}): Promise<ReconcileOrderResult> {
  const { order, checkStatus, store, nowIso = new Date().toISOString() } = params;

  if (order.payment_status === "paid") {
    return { outcome: "skipped", orderId: order.id, reason: "already_paid" };
  }

  if (!order.phonepe_merchant_transaction_id) {
    return { outcome: "skipped", orderId: order.id, reason: "missing_merchant_order_id" };
  }

  let status: PhonePeStatusResponse;
  try {
    status = await checkStatus(order.phonepe_merchant_transaction_id);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Order status API error";
    return { outcome: "kept_error", orderId: order.id, error: message };
  }

  const state = String(status.state ?? "PENDING").toUpperCase();

  if (state === "COMPLETED") {
    const nextOrderStatus =
      order.order_status === "pending_payment" ||
      order.order_status === "payment_failed"
        ? "confirmed"
        : order.order_status;

    const alreadyReleased = !order.stock_reserved;
    const patch: Parameters<PhonePeOrderStore["markPaid"]>[1] = {
      payment_status: "paid",
      order_status: nextOrderStatus,
      phonepe_transaction_id: status.transactionId,
      paid_at: nowIso,
      ...(alreadyReleased
        ? { admin_notes: appendLatePaymentNote(order.admin_notes) }
        : {}),
    };

    await store.markPaid(order.id, patch);

    return {
      outcome: alreadyReleased ? "marked_paid_late_flagged" : "marked_paid",
      orderId: order.id,
    };
  }

  if (state === "FAILED") {
    if (order.order_status !== "pending_payment") {
      return { outcome: "skipped", orderId: order.id, reason: "not_pending_payment" };
    }
    const stockReleased = await store.releaseStock(order.id);
    await store.markFailed(order.id, {
      payment_status: "failed",
      order_status: "payment_failed",
      cancel_reason: "PhonePe payment failed/expired. Stock released.",
    });
    return { outcome: "released_failed", orderId: order.id, stockReleased };
  }

  // PENDING or unrecognized state: keep stock reserved and retry next time.
  return { outcome: "kept_pending", orderId: order.id, state };
}

export function createSupabasePhonePeStore(admin: SupabaseClient): PhonePeOrderStore {
  return {
    async markPaid(orderId, patch) {
      const { error } = await admin.from("orders").update(patch).eq("id", orderId);
      if (error) throw error;
    },
    async releaseStock(orderId) {
      const { data, error } = await admin.rpc("release_order_stock", {
        p_order_id: orderId,
      });
      if (error) throw error;
      return Boolean(data);
    },
    async markFailed(orderId, patch) {
      const { error } = await admin.from("orders").update(patch).eq("id", orderId);
      if (error) throw error;
    },
  };
}

/**
 * Checks expired unpaid PhonePe orders against PhonePe's Order Status API before
 * releasing any reserved stock. Never call raw `expire_unpaid_orders` directly.
 */
export async function reconcileExpiredPhonePeOrders(params: {
  admin: SupabaseClient;
  checkStatus: (merchantOrderId: string) => Promise<PhonePeStatusResponse>;
  olderThanMinutes?: number;
  limit?: number;
}) {
  const olderThanMinutes = Math.max(1, params.olderThanMinutes ?? PHONEPE_EXPIRY_MINUTES);
  const limit = Math.max(1, Math.min(100, params.limit ?? 25));
  const cutoffIso = new Date(Date.now() - olderThanMinutes * 60_000).toISOString();

  const { data: candidates, error } = await params.admin
    .from("orders")
    .select(
      "id, order_number, phonepe_merchant_transaction_id, payment_status, order_status, stock_reserved, admin_notes"
    )
    .eq("payment_method", "phonepe")
    .eq("payment_status", "pending")
    .eq("order_status", "pending_payment")
    .eq("stock_reserved", true)
    .lt("created_at", cutoffIso)
    .order("created_at", { ascending: true })
    .limit(limit);

  if (error) throw error;

  const store = createSupabasePhonePeStore(params.admin);
  const summary = {
    checked: 0,
    markedPaid: 0,
    flaggedLate: 0,
    releasedFailed: 0,
    keptPending: 0,
    keptError: 0,
    skipped: 0,
  };

  for (const row of (candidates ?? []) as PhonePeExpiryCandidate[]) {
    summary.checked += 1;
    const result = await reconcilePhonePeOrder({
      order: row,
      checkStatus: params.checkStatus,
      store,
    });
    if (result.outcome === "marked_paid") summary.markedPaid += 1;
    else if (result.outcome === "marked_paid_late_flagged") summary.flaggedLate += 1;
    else if (result.outcome === "released_failed") summary.releasedFailed += 1;
    else if (result.outcome === "kept_pending") summary.keptPending += 1;
    else if (result.outcome === "kept_error") summary.keptError += 1;
    else summary.skipped += 1;
  }

  return summary;
}
