"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2, Search } from "lucide-react";
import { formatINR } from "@/lib/products";
import {
  ORDER_STATUS_BADGE,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  RETURN_STATUS_LABEL,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type ReturnStatus,
} from "@/lib/orders";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { OrderStatusTimeline } from "@/components/order-status-timeline";

type TrackedOrder = {
  id: string;
  order_number: string;
  created_at: string;
  updated_at: string;
  order_status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  return_status: ReturnStatus;
  shipping_pincode: string;
  delivery_rule_label: string | null;
  subtotal: number;
  delivery_charge: number;
  total_amount: number;
  items: { item_code: string; product_name: string; qty: number }[];
};

export function TrackOrderClient() {
  const [orderNumber, setOrderNumber] = useState("");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<TrackedOrder | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setOrder(null);
    setLoading(true);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_number: orderNumber.trim().toUpperCase(),
          contact: contact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not find that order.");
        return;
      }
      setOrder(data.order as TrackedOrder);
    } catch {
      setError("Network error while checking order status.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-6">
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="track-number">
              Order number
            </label>
            <Input
              id="track-number"
              required
              placeholder="e.g. GS-01001"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="track-contact">
              Phone or email used on order
            </label>
            <Input
              id="track-contact"
              required
              placeholder="10-digit phone or email"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={loading} className="gap-2">
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4" aria-hidden="true" />
            )}
            Check status
          </Button>
        </form>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </div>
        )}
      </Card>

      {order && (
        <Card className="space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{order.order_number}</h2>
              <p className="text-xs text-[var(--muted-foreground)]">
                Placed {new Date(order.created_at).toLocaleString("en-IN")} · Pincode{" "}
                {order.shipping_pincode}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant={ORDER_STATUS_BADGE[order.order_status]}>
                {ORDER_STATUS_LABEL[order.order_status]}
              </Badge>
              <Badge variant="outline">
                {order.payment_method === "cod" ? "COD" : "PhonePe"} ·{" "}
                {PAYMENT_STATUS_LABEL[order.payment_status]}
              </Badge>
              {order.return_status !== "none" && (
                <Badge variant="warning">{RETURN_STATUS_LABEL[order.return_status]}</Badge>
              )}
            </div>
          </div>

          <OrderStatusTimeline status={order.order_status} />

          <div className="space-y-2 border-t border-[var(--border)] pt-4 text-sm">
            <div className="font-semibold">Items ({order.items.length})</div>
            <ul className="space-y-1 text-[var(--muted-foreground)]">
              {order.items.map((it) => (
                <li key={it.item_code}>
                  {it.qty} × {it.product_name}{" "}
                  <span className="text-xs">(#{it.item_code})</span>
                </li>
              ))}
            </ul>
            <div className="pt-2 font-bold text-[var(--foreground)]">
              Total: {formatINR(order.total_amount)} (Delivery:{" "}
              {Number(order.delivery_charge) === 0
                ? "Free"
                : formatINR(order.delivery_charge)}
              )
            </div>
          </div>

          <div className="flex flex-wrap gap-3 border-t border-[var(--border)] pt-4 text-sm">
            <Link
              href={`/orders/${order.id}`}
              className="font-medium text-[var(--primary)] hover:underline"
            >
              Open full order &amp; invoice (sign in required) →
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}
