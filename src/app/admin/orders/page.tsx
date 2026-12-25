import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatINR } from "@/lib/products";
import {
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  RETURN_STATUS_LABEL,
  type OrderStatus,
  type PaymentStatus,
  type ReturnStatus,
} from "@/lib/orders";
import { isLatePaymentReviewNeeded } from "@/lib/phonepe-expiry";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "all", label: "All orders" },
  { key: "active", label: "To pack/ship" },
  { key: "returns", label: "Returns" },
  { key: "cancelled", label: "Cancelled" },
  { key: "delivered", label: "Delivered" },
];

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const sp = await searchParams;
  const filter = sp.filter ?? "all";
  const supabase = await createClient();

  let query = supabase
    .from("orders")
    .select(
      "id, order_number, customer_name, customer_phone, shipping_pincode, total_amount, payment_method, payment_status, order_status, return_status, refund_status, stock_reserved, admin_notes, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (filter === "active") {
    query = query.in("order_status", ["placed", "confirmed", "packed", "shipped"]);
  } else if (filter === "returns") {
    query = query.neq("return_status", "none");
  } else if (filter === "cancelled") {
    query = query.eq("order_status", "cancelled");
  } else if (filter === "delivered") {
    query = query.eq("order_status", "delivered");
  }

  const { data: orders } = await query;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Orders</h2>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key === "all" ? "/admin/orders" : `/admin/orders?filter=${f.key}`}
              className={`inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium ${
                filter === f.key
                  ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                  : "border-[var(--border)] bg-white hover:bg-[var(--muted)]"
              }`}
            >
              {f.label}
            </Link>
          ))}
        </div>
      </div>

      {!orders || orders.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[var(--muted-foreground)]">
          No orders match this filter.
        </Card>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const st = order.order_status as OrderStatus;
            const ps = order.payment_status as PaymentStatus;
            const rs = order.return_status as ReturnStatus;
            return (
              <Link key={order.id} href={`/admin/orders/${order.id}`} className="block">
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:border-[var(--primary)]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{order.order_number}</span>
                      <Badge variant={ORDER_STATUS_BADGE[st]}>
                        {ORDER_STATUS_LABEL[st]}
                      </Badge>
                      {rs !== "none" && (
                        <Badge variant="warning">{RETURN_STATUS_LABEL[rs]}</Badge>
                      )}
                      {order.refund_status === "pending" && (
                        <Badge variant="danger">Refund pending</Badge>
                      )}
                      {isLatePaymentReviewNeeded(order) && (
                        <Badge variant="danger">Action: refund or restock</Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {order.customer_name} ({order.customer_phone}) ·{" "}
                      {order.shipping_pincode} ·{" "}
                      {order.payment_method === "cod" ? "COD" : "PhonePe"} (
                      {PAYMENT_STATUS_LABEL[ps]}) ·{" "}
                      {new Date(order.created_at).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold">
                      {formatINR(order.total_amount)}
                    </div>
                    <div className="text-xs font-medium text-[var(--primary)]">
                      Manage →
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
