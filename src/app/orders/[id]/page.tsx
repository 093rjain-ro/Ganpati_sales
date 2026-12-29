import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatINR, isSupabaseConfigured } from "@/lib/products";
import {
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  REFUND_STATUS_LABEL,
  RETURN_STATUS_LABEL,
  canCustomerCancel,
  canCustomerRequestReturn,
  type OrderRecord,
} from "@/lib/orders";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OrderActionsClient } from "@/components/order-actions-client";
import { OrderStatusTimeline } from "@/components/order-status-timeline";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <Card className="p-6">Database not connected yet.</Card>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    redirect("/login");
  }

  const { id } = await params;
  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", id)
    .eq("user_id", userData.user.id)
    .maybeSingle();

  if (error || !data) {
    notFound();
  }

  const order = data as unknown as OrderRecord;

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/orders"
          className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to my orders
        </Link>
        <Link
          href={`/orders/${order.id}/invoice`}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-4 text-sm font-medium hover:bg-[var(--muted)]"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          View / Print Invoice
        </Link>
      </div>

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{order.order_number}</h1>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              Placed on {new Date(order.created_at).toLocaleString("en-IN")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge variant={ORDER_STATUS_BADGE[order.order_status]}>
              {ORDER_STATUS_LABEL[order.order_status]}
            </Badge>
            <Badge
              variant={
                order.payment_status === "paid"
                  ? "success"
                  : order.payment_status === "failed"
                  ? "danger"
                  : "outline"
              }
            >
              {order.payment_method === "cod" ? "COD" : "PhonePe"} ·{" "}
              {PAYMENT_STATUS_LABEL[order.payment_status]}
            </Badge>
          </div>
        </div>

        <OrderStatusTimeline status={order.order_status} />

        {(order.return_status !== "none" || order.refund_status !== "none") && (
          <div className="flex flex-wrap gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
            {order.return_status !== "none" && (
              <div>
                <strong>Return:</strong> {RETURN_STATUS_LABEL[order.return_status]}
                {order.return_reason ? ` — ${order.return_reason}` : ""}
              </div>
            )}
            {order.refund_status !== "none" && (
              <div>
                <strong>Refund:</strong> {REFUND_STATUS_LABEL[order.refund_status]} (
                {formatINR(order.refund_amount)})
                {order.refund_reference ? ` · Ref: ${order.refund_reference}` : ""}
              </div>
            )}
          </div>
        )}

        {order.cancel_reason && order.order_status === "cancelled" && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            <strong>Cancelled:</strong> {order.cancel_reason}
          </div>
        )}

        <div className="grid gap-4 border-t border-[var(--border)] pt-4 text-sm sm:grid-cols-2">
          <div>
            <div className="font-semibold">Delivery address</div>
            <p className="mt-1 whitespace-pre-line text-[var(--muted-foreground)]">
              {order.customer_name}
              {"\n"}
              {order.shipping_address}
              {"\n"}Pincode: {order.shipping_pincode}
              {"\n"}Phone: {order.customer_phone}
            </p>
          </div>
          <div>
            <div className="font-semibold">Order notes &amp; payment</div>
            <p className="mt-1 text-[var(--muted-foreground)]">
              {order.delivery_rule_label
                ? `Delivery rule: ${order.delivery_rule_label}`
                : "Standard Chhattisgarh delivery"}
            </p>
            {order.phonepe_transaction_id && (
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                PhonePe Txn ID: <code>{order.phonepe_transaction_id}</code>
              </p>
            )}
            {order.customer_notes && (
              <p className="mt-1 text-[var(--muted-foreground)]">
                Note: {order.customer_notes}
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold">Items</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3">Qty</th>
                <th className="py-2 pr-3">Unit price</th>
                <th className="py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(order.order_items ?? []).map((item) => (
                <tr key={item.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium">{item.product_name}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">
                      #{item.item_code}
                    </div>
                  </td>
                  <td className="py-2.5 pr-3">{item.qty}</td>
                  <td className="py-2.5 pr-3">{formatINR(item.unit_price)}</td>
                  <td className="py-2.5 text-right font-semibold">
                    {formatINR(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="mt-4 ml-auto max-w-xs space-y-1.5 border-t border-[var(--border)] pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-[var(--muted-foreground)]">Subtotal</dt>
            <dd>{formatINR(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-[var(--muted-foreground)]">Delivery</dt>
            <dd>
              {Number(order.delivery_charge) === 0
                ? "Free"
                : formatINR(order.delivery_charge)}
            </dd>
          </div>
          <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-bold">
            <dt>Total</dt>
            <dd>{formatINR(order.total_amount)}</dd>
          </div>
        </dl>
      </Card>

      <OrderActionsClient
        orderId={order.id}
        canCancel={canCustomerCancel(order.order_status)}
        canReturn={canCustomerRequestReturn(order)}
      />
    </div>
  );
}
