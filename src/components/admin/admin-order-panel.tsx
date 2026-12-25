"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ALL_ORDER_STATUSES,
  ORDER_STATUS_LABEL,
  RETURN_STATUS_LABEL,
  type OrderRecord,
  type OrderStatus,
  type PaymentStatus,
  type RefundStatus,
} from "@/lib/orders";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

export function AdminOrderPanel({ order }: { order: OrderRecord }) {
  const router = useRouter();
  const [orderStatus, setOrderStatus] = useState<OrderStatus>(order.order_status);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(order.payment_status);
  const [refundStatus, setRefundStatus] = useState<RefundStatus>(order.refund_status);
  const [refundAmount, setRefundAmount] = useState(String(order.refund_amount ?? 0));
  const [refundRef, setRefundRef] = useState(order.refund_reference ?? "");
  const [refundNotes, setRefundNotes] = useState(order.refund_notes ?? "");
  const [adminNotes, setAdminNotes] = useState(order.admin_notes ?? "");

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function sendPatch(payload: Record<string, unknown>, successText: string) {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error ?? "Update failed.");
      } else {
        setMsg(successText);
        router.refresh();
      }
    } catch {
      setErr("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveStatus(e: React.FormEvent) {
    e.preventDefault();
    if (
      orderStatus === "cancelled" &&
      order.order_status !== "cancelled" &&
      !window.confirm("Cancel this order and release reserved stock?")
    ) {
      return;
    }
    await sendPatch(
      {
        order_status: orderStatus,
        payment_status: paymentStatus,
        admin_notes: adminNotes,
      },
      "Order updated."
    );
  }

  async function handleSaveRefund(e: React.FormEvent) {
    e.preventDefault();
    await sendPatch(
      {
        refund_status: refundStatus,
        refund_amount: refundAmount,
        refund_reference: refundRef,
        refund_notes: refundNotes,
      },
      "Refund record saved."
    );
  }

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {err}
        </div>
      )}

      <Card className="space-y-3 p-5">
        <h3 className="text-base font-semibold">Status &amp; payment</h3>
        <form onSubmit={handleSaveStatus} className="space-y-3 text-sm">
          <label className="block space-y-1">
            <span className="font-medium">Order status</span>
            <select
              value={orderStatus}
              onChange={(e) => setOrderStatus(e.target.value as OrderStatus)}
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-white px-3"
            >
              {ALL_ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ORDER_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-medium">Payment status</span>
            <select
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-white px-3"
            >
              <option value="pending">Pending</option>
              <option value="paid">Paid</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-medium">Admin notes (internal)</span>
            <Textarea
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Transport details, LR number, call notes..."
              className="min-h-[70px]"
            />
          </label>

          <Button type="submit" size="sm" className="w-full" disabled={busy}>
            Save status
          </Button>
        </form>
      </Card>

      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold">Returns</h3>
          <Badge variant={order.return_status === "requested" ? "warning" : "default"}>
            {RETURN_STATUS_LABEL[order.return_status]}
          </Badge>
        </div>

        {order.return_reason && (
          <p className="text-xs text-[var(--muted-foreground)]">
            Reason: {order.return_reason}
          </p>
        )}

        {order.return_status === "requested" && (
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              className="flex-1"
              disabled={busy}
              onClick={() =>
                sendPatch(
                  { return_status: "approved" },
                  "Return approved. Confirm receipt before restocking."
                )
              }
            >
              Approve
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="flex-1"
              disabled={busy}
              onClick={() =>
                sendPatch({ return_status: "rejected" }, "Return rejected.")
              }
            >
              Reject
            </Button>
          </div>
        )}

        {order.return_status === "approved" && !order.restocked && (
          <div className="space-y-2">
            <p className="text-xs text-amber-900">
              Only click below after you physically receive and check the returned
              goods.
            </p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="w-full"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Confirm returned items were received and add quantities back to stock?"
                  )
                ) {
                  sendPatch(
                    { action: "restock_return" },
                    "Stock restocked and return completed."
                  );
                }
              }}
            >
              Confirm received &amp; restock
            </Button>
          </div>
        )}

        {order.restocked && (
          <p className="text-xs font-medium text-emerald-800">
            Restocked on{" "}
            {order.restocked_at
              ? new Date(order.restocked_at).toLocaleString("en-IN")
              : "confirmed"}
          </p>
        )}
      </Card>

      <Card className="space-y-3 p-5">
        <h3 className="text-base font-semibold">Refund record</h3>
        <form onSubmit={handleSaveRefund} className="space-y-3 text-sm">
          <label className="block space-y-1">
            <span className="font-medium">Refund status</span>
            <select
              value={refundStatus}
              onChange={(e) => setRefundStatus(e.target.value as RefundStatus)}
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-white px-3"
            >
              <option value="none">No refund</option>
              <option value="pending">Pending</option>
              <option value="processed">Processed (refunded)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-medium">Refund amount (₹)</span>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
            />
          </label>
          <label className="block space-y-1">
            <span className="font-medium">Reference / Razorpay refund ID</span>
            <Input
              value={refundRef}
              onChange={(e) => setRefundRef(e.target.value)}
              placeholder="rfnd_... or UTR"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-medium">Refund notes</span>
            <Textarea
              value={refundNotes}
              onChange={(e) => setRefundNotes(e.target.value)}
              className="min-h-[60px]"
            />
          </label>
          <Button type="submit" size="sm" variant="outline" className="w-full" disabled={busy}>
            Save refund
          </Button>
        </form>
      </Card>
    </div>
  );
}
