import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatINR } from "@/lib/products";
import type { OrderRecord } from "@/lib/orders";
import { isLatePaymentReviewNeeded } from "@/lib/phonepe-expiry";
import { Card } from "@/components/ui/card";
import { AdminOrderPanel } from "@/components/admin/admin-order-panel";

export const dynamic = "force-dynamic";

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    notFound();
  }

  const order = data as unknown as OrderRecord;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/orders"
          className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to orders
        </Link>
        <Link
          href={`/orders/${order.id}/invoice`}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-4 text-sm font-medium hover:bg-[var(--muted)]"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          View / Print Invoice
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {isLatePaymentReviewNeeded(order) && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-950">
              <strong className="block">
                Action required: Payment succeeded after stock was released
              </strong>
              <span>
                Check live stock and either re-reserve/fulfill this order
                manually or record a refund in the Refund panel on the right.
              </span>
            </div>
          )}
          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-2xl font-bold">{order.order_number}</h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Placed {new Date(order.created_at).toLocaleString("en-IN")} · Stock{" "}
                  {order.stock_reserved ? "reserved" : "released"}
                </p>
              </div>
              <div className="text-xl font-bold">{formatINR(order.total_amount)}</div>
            </div>

            <div className="grid gap-4 border-t border-[var(--border)] pt-3 text-sm sm:grid-cols-2">
              <div>
                <div className="font-semibold">Customer &amp; address</div>
                <p className="mt-1 whitespace-pre-line text-[var(--muted-foreground)]">
                  {order.customer_name}
                  {"\n"}
                  {order.customer_phone} · {order.customer_email}
                  {"\n"}
                  {order.shipping_address}
                  {"\n"}Pincode: {order.shipping_pincode}
                </p>
              </div>
              <div>
                <div className="font-semibold">Payment &amp; delivery</div>
                <p className="mt-1 text-[var(--muted-foreground)]">
                  Method: {order.payment_method === "cod" ? "COD" : "PhonePe"}
                </p>
                {order.phonepe_merchant_transaction_id && (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    PhonePe Merchant Txn: <code>{order.phonepe_merchant_transaction_id}</code>
                  </p>
                )}
                {order.phonepe_transaction_id && (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    PhonePe Txn ID: <code>{order.phonepe_transaction_id}</code>
                  </p>
                )}
                {order.delivery_rule_label && (
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Rule: {order.delivery_rule_label}
                  </p>
                )}
                {order.customer_notes && (
                  <p className="mt-1 text-xs">
                    <strong>Customer note:</strong> {order.customer_notes}
                  </p>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="text-lg font-semibold">Items</h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Rate</th>
                    <th className="py-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(order.order_items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 pr-3">
                        <div className="font-medium">{item.product_name}</div>
                        <div className="text-xs text-[var(--muted-foreground)]">
                          #{item.item_code}
                          {item.hsn_code ? ` · HSN ${item.hsn_code}` : ""}
                          {item.gst_rate !== null ? ` · GST ${item.gst_rate}%` : ""}
                        </div>
                      </td>
                      <td className="py-2 pr-3">{item.qty}</td>
                      <td className="py-2 pr-3">{formatINR(item.unit_price)}</td>
                      <td className="py-2 text-right font-semibold">
                        {formatINR(item.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-4 ml-auto max-w-xs space-y-1 border-t border-[var(--border)] pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--muted-foreground)]">Subtotal</dt>
                <dd>{formatINR(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--muted-foreground)]">Delivery</dt>
                <dd>{formatINR(order.delivery_charge)}</dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2 font-bold">
                <dt>Total</dt>
                <dd>{formatINR(order.total_amount)}</dd>
              </div>
            </dl>
          </Card>
        </div>

        <div>
          <AdminOrderPanel order={order} />
        </div>
      </div>
    </div>
  );
}
