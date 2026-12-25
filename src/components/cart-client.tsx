"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Minus, Plus, Trash2, ShoppingBag, Truck, AlertCircle, CheckCircle2 } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { ProductImage } from "@/components/product-image";
import { formatINR } from "@/lib/products";
import type { PricedCartLine } from "@/lib/pricing";
import type { DeliveryEvaluation } from "@/lib/delivery";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

export function CartClient() {
  const { items, hydrated, updateQty, removeItem, clearCart } = useCart();
  const [pricedItems, setPricedItems] = useState<PricedCartLine[]>([]);
  const [subtotal, setSubtotal] = useState(0);
  const [totalWeightKg, setTotalWeightKg] = useState(0);
  const [stockErrors, setStockErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const [pincode, setPincode] = useState("");
  const [delivery, setDelivery] = useState<DeliveryEvaluation | null>(null);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [checkingPin, setCheckingPin] = useState(false);

  // Delivery quote request form state
  const [quoteName, setQuoteName] = useState("");
  const [quotePhone, setQuotePhone] = useState("");
  const [quoteAddress, setQuoteAddress] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");
  const [quoteSending, setQuoteSending] = useState(false);
  const [quoteResult, setQuoteResult] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const refreshPricing = useCallback(
    async (pinToCheck?: string) => {
      if (items.length === 0) {
        setPricedItems([]);
        setSubtotal(0);
        setTotalWeightKg(0);
        setStockErrors([]);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch("/api/cart/price", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: items.map((i) => ({ item_code: i.item_code, qty: i.qty })),
            pincode: pinToCheck && /^\d{6}$/.test(pinToCheck) ? pinToCheck : undefined,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          setPricedItems(data.items ?? []);
          setSubtotal(Number(data.subtotal ?? 0));
          setTotalWeightKg(Number(data.totalWeightKg ?? 0));
          setStockErrors(data.errors ?? []);
          if (data.delivery) setDelivery(data.delivery);
        }
      } catch {
        // Keep last display
      } finally {
        setLoading(false);
      }
    },
    [items]
  );

  useEffect(() => {
    if (!hydrated) return;
    refreshPricing(delivery?.pincode);
  }, [hydrated, items, refreshPricing, delivery?.pincode]);

  async function handleCheckPincode(e: React.FormEvent) {
    e.preventDefault();
    setDeliveryError(null);
    setQuoteResult(null);
    const clean = pincode.trim();
    if (!/^\d{6}$/.test(clean)) {
      setDeliveryError("Enter a valid 6-digit Chhattisgarh pincode.");
      return;
    }
    setCheckingPin(true);
    try {
      const res = await fetch("/api/delivery/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pincode: clean,
          items: items.map((i) => ({ item_code: i.item_code, qty: i.qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDeliveryError(data.error ?? "Could not check pincode.");
        setDelivery(null);
      } else {
        setDelivery(data as DeliveryEvaluation);
      }
    } catch {
      setDeliveryError("Network error. Please try again.");
    } finally {
      setCheckingPin(false);
    }
  }

  async function handleSubmitQuote(e: React.FormEvent) {
    e.preventDefault();
    setQuoteError(null);
    setQuoteResult(null);
    setQuoteSending(true);
    try {
      const res = await fetch("/api/delivery/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: quoteName,
          phone: quotePhone,
          pincode: pincode.trim(),
          address: quoteAddress,
          notes: quoteNotes,
          items: items.map((i) => ({ item_code: i.item_code, qty: i.qty })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuoteError(data.error ?? "Could not submit quote request.");
      } else {
        setQuoteResult(
          "Delivery quote request sent! Our shop team will call or message you with the delivery charge."
        );
        setQuoteNotes("");
      }
    } catch {
      setQuoteError("Network error. Please try again.");
    } finally {
      setQuoteSending(false);
    }
  }

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Card className="p-8 text-center text-sm text-[var(--muted-foreground)]">
          Loading cart...
        </Card>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card className="p-8 text-center">
          <ShoppingBag className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h1 className="mt-3 text-xl font-bold">Your cart is empty</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Browse hardware &amp; electrical items and add them to your cart.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
          >
            Browse products
          </Link>
        </Card>
      </div>
    );
  }

  const pricedMap = new Map(pricedItems.map((p) => [p.item_code, p]));
  const displaySubtotal =
    pricedItems.length > 0
      ? subtotal
      : items.reduce((s, i) => s + i.unit_price * i.qty, 0);
  const hasDeliveryCharge = delivery && delivery.serviceable && !delivery.needsQuote && delivery.charge !== null;
  const estTotal = hasDeliveryCharge
    ? displaySubtotal + Number(delivery.charge)
    : displaySubtotal;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Your cart</h1>
        <button
          type="button"
          onClick={clearCart}
          className="text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--destructive)]"
        >
          Clear cart
        </button>
      </div>

      {stockErrors.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <ul className="list-disc space-y-1 pl-4">
              {stockErrors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {items.map((item) => {
            const priced = pricedMap.get(item.item_code);
            const unitPrice = priced ? priced.unit_price : item.unit_price;
            const lineTotal = priced ? priced.line_total : unitPrice * item.qty;

            return (
              <Card key={item.item_code} className="flex gap-3 p-3 sm:p-4">
                <Link
                  href={`/products/${encodeURIComponent(item.item_code)}`}
                  className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--muted)] sm:h-24 sm:w-24"
                >
                  <ProductImage
                    imagePath={priced?.image_path ?? item.image_path}
                    alt={item.name}
                    itemCode={item.item_code}
                  />
                </Link>

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/products/${encodeURIComponent(item.item_code)}`}
                        className="line-clamp-2 font-semibold text-[var(--foreground)] hover:underline"
                      >
                        {priced?.product_name ?? item.name}
                      </Link>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
                        <span>#{item.item_code}</span>
                        <span>{formatINR(unitPrice)} each</span>
                        {priced?.bulk_tier_applied && (
                          <Badge variant="success">
                            Bulk {priced.bulk_tier_applied}+ rate
                          </Badge>
                        )}
                        {(priced?.confirm_piece_or_pack ?? item.confirm_piece_or_pack) && (
                          <Badge variant="warning">Confirm piece/pack</Badge>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-bold">
                      {formatINR(lineTotal)}
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2">
                    <div className="inline-flex h-9 items-center rounded-lg border border-[var(--border)] bg-white">
                      <button
                        type="button"
                        onClick={() => updateQty(item.item_code, item.qty - 1)}
                        className="flex h-full w-9 items-center justify-center hover:bg-[var(--muted)]"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="min-w-9 text-center text-sm font-medium">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.item_code, item.qty + 1)}
                        disabled={
                          priced !== undefined && item.qty >= priced.available_stock
                        }
                        className="flex h-full w-9 items-center justify-center hover:bg-[var(--muted)] disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.item_code)}
                      className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[var(--muted-foreground)] hover:bg-red-50 hover:text-[var(--destructive)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <div className="flex items-center gap-2 font-semibold">
              <Truck className="h-4 w-4 text-[var(--primary)]" aria-hidden="true" />
              Check Chhattisgarh delivery
            </div>
            <form onSubmit={handleCheckPincode} className="flex gap-2">
              <Input
                value={pincode}
                onChange={(e) =>
                  setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="6-digit pincode"
                inputMode="numeric"
                maxLength={6}
                aria-label="Delivery pincode"
              />
              <Button type="submit" size="sm" disabled={checkingPin}>
                {checkingPin ? "..." : "Check"}
              </Button>
            </form>

            {deliveryError && (
              <p className="text-sm text-[var(--destructive)]">{deliveryError}</p>
            )}

            {delivery && !delivery.needsQuote && delivery.serviceable && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Deliverable to {delivery.pincode}
                  {delivery.areaName ? ` (${delivery.areaName})` : ""}
                </div>
                <p className="mt-1">{delivery.reason}</p>
                <p className="mt-1 text-xs">
                  Charge:{" "}
                  <strong>
                    {delivery.charge === 0 ? "Free" : formatINR(delivery.charge ?? 0)}
                  </strong>{" "}
                  · {delivery.codAllowed ? "COD available" : "Prepaid only"}
                </p>
              </div>
            )}

            {delivery && (delivery.needsQuote || !delivery.serviceable) && (
              <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                <p>{delivery.reason}</p>
                {quoteResult ? (
                  <p className="font-medium text-emerald-800">{quoteResult}</p>
                ) : (
                  <form onSubmit={handleSubmitQuote} className="space-y-2.5 pt-1">
                    <div className="font-semibold">Request a delivery quote</div>
                    <Input
                      required
                      value={quoteName}
                      onChange={(e) => setQuoteName(e.target.value)}
                      placeholder="Your name"
                      className="h-10 bg-white text-sm"
                    />
                    <Input
                      required
                      value={quotePhone}
                      onChange={(e) => setQuotePhone(e.target.value)}
                      placeholder="Phone / WhatsApp number"
                      className="h-10 bg-white text-sm"
                    />
                    <Input
                      value={quoteAddress}
                      onChange={(e) => setQuoteAddress(e.target.value)}
                      placeholder="Village / town / landmark (optional)"
                      className="h-10 bg-white text-sm"
                    />
                    <Textarea
                      value={quoteNotes}
                      onChange={(e) => setQuoteNotes(e.target.value)}
                      placeholder="Any delivery notes (optional)"
                      className="min-h-[70px] bg-white text-sm"
                    />
                    {quoteError && (
                      <p className="text-xs text-[var(--destructive)]">{quoteError}</p>
                    )}
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      className="w-full bg-white"
                      disabled={quoteSending}
                    >
                      {quoteSending ? "Sending..." : "Send quote request"}
                    </Button>
                  </form>
                )}
              </div>
            )}
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="text-lg font-semibold">Summary</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--muted-foreground)]">
                  Items subtotal {loading ? "(updating...)" : ""}
                </dt>
                <dd className="font-medium">{formatINR(displaySubtotal)}</dd>
              </div>
              {totalWeightKg > 0 && (
                <div className="flex justify-between">
                  <dt className="text-[var(--muted-foreground)]">Est. weight</dt>
                  <dd className="font-medium">{totalWeightKg} kg</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[var(--muted-foreground)]">Delivery</dt>
                <dd className="font-medium">
                  {hasDeliveryCharge
                    ? delivery.charge === 0
                      ? "Free"
                      : formatINR(delivery.charge ?? 0)
                    : delivery?.needsQuote
                    ? "Quote needed"
                    : "Checked at checkout"}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-bold">
                <dt>Estimated total</dt>
                <dd>{formatINR(estTotal)}</dd>
              </div>
            </dl>
            <p className="text-xs text-[var(--muted-foreground)]">
              Final prices, bulk tiers, stock, and delivery charges are verified
              by the server when you place the order.
            </p>
            <Link
              href={`/checkout${
                /^\d{6}$/.test(pincode) ? `?pincode=${encodeURIComponent(pincode)}` : ""
              }`}
              className={`inline-flex h-12 w-full items-center justify-center rounded-lg bg-[var(--primary)] px-5 text-base font-medium text-white hover:bg-[var(--primary-hover)] ${
                stockErrors.length > 0 ? "pointer-events-none opacity-50" : ""
              }`}
            >
              Proceed to checkout
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
