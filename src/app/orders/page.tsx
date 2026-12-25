import Link from "next/link";
import { redirect } from "next/navigation";
import { Package } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatINR, isSupabaseConfigured } from "@/lib/products";
import {
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  RETURN_STATUS_LABEL,
  type OrderStatus,
  type PaymentStatus,
  type ReturnStatus,
} from "@/lib/orders";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "My Orders · Ganpati Sales",
};

export default async function OrdersPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <Card className="p-6">
          <h1 className="text-xl font-bold">Orders not connected yet</h1>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    redirect("/login");
  }

  const { data: orders } = await supabase
    .from("orders")
    .select(
      "id, order_number, created_at, total_amount, payment_method, payment_status, order_status, return_status, shipping_pincode"
    )
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false });

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">My orders</h1>
        <Link
          href="/"
          className="text-sm font-medium text-[var(--primary)] hover:underline"
        >
          Continue shopping →
        </Link>
      </div>

      {!orders || orders.length === 0 ? (
        <Card className="p-8 text-center">
          <Package className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold">No orders yet</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Orders you place will appear here with live status and invoice info.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
          >
            Browse products
          </Link>
        </Card>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const status = order.order_status as OrderStatus;
            const payStatus = order.payment_status as PaymentStatus;
            const retStatus = order.return_status as ReturnStatus;
            return (
              <Link key={order.id} href={`/orders/${order.id}`} className="block">
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:border-[var(--primary)]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{order.order_number}</span>
                      <Badge variant={ORDER_STATUS_BADGE[status]}>
                        {ORDER_STATUS_LABEL[status]}
                      </Badge>
                      {retStatus !== "none" && (
                        <Badge variant="warning">{RETURN_STATUS_LABEL[retStatus]}</Badge>
                      )}
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {new Date(order.created_at).toLocaleString("en-IN")} · Pincode{" "}
                      {order.shipping_pincode} ·{" "}
                      {order.payment_method === "cod" ? "COD" : "PhonePe"} (
                      {PAYMENT_STATUS_LABEL[payStatus]})
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold">
                      {formatINR(order.total_amount)}
                    </div>
                    <div className="text-xs font-medium text-[var(--primary)]">
                      View details →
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
