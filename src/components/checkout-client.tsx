"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, CreditCard, Banknote, ShieldCheck } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { formatINR } from "@/lib/products";
import type { PricedCartLine } from "@/lib/pricing";
import type { DeliveryEvaluation } from "@/lib/delivery";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

export function CheckoutClient({
  userEmail,
  initialName,
  initialPhone,
  initialPincode,
  phonePeEnabled,
}: {
  userEmail: string;
  initialName: string;
  initialPhone: string;
  initialPincode: string;
  phonePeEnabled: boolean;
}) {
  const router = useRouter();
  const { items, hydrated, clearCart } = useCart();

  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone);
  const [pincode, setPincode] = useState(initialPincode);
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "phonepe">("cod");

  const [pricedItems, setPricedItems] = useState<PricedCartLine[]>([]);
  const [subtotal, setSubtotal] = useState(0);
  const [totalWeightKg, setTotalWeightKg] = useState(0);
  const [pricingErrors, setPricingErrors] = useState<string[]>([]);
  const [delivery, setDelivery] = useState<DeliveryEvaluation | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsQuote, setNeedsQuote] = useState(false);

  const refreshServerSummary = useCallback(
    async (pin: string) => {
      if (items.length === 0) return;
      setLoadingSummary(true);
      try {
        const res = await fetch("/api/cart/price", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items: items.map((i) => ({ item_code: i.item_code, qty: i.qty })),
            pincode: /^\d{6}$/.test(pin) ? pin : undefined,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          setPricedItems(data.items ?? []);
          setSubtotal(Number(data.subtotal ?? 0));
          setTotalWeightKg(Number(data.totalWeightKg ?? 0));
          setPricingErrors(data.errors ?? []);
          setDelivery(data.delivery ?? null);
          setNeedsQuote(Boolean(data.delivery && (data.delivery.needsQuote || !data.delivery.serviceable)));
          if (data.delivery && !data.delivery.codAllowed && phonePeEnabled) {
            setPaymentMethod("phonepe");
          }
        }
      } catch {
        // Keep last state
      } finally {
        setLoadingSummary(false);
      }
    },
    [items, phonePeEnabled]
  );

  useEffect(() => {
    if (!hydrated) return;
    refreshServerSummary(pincode.trim());
  }, [hydrated, pincode, refreshServerSummary]);

  if (!hydrated) {
    return (
      <Card className="p-8 text-center text-sm text-[var(--muted-foreground)]">
        Loading checkout...
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-xl font-bold">Your cart is empty</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Add items to your cart before checking out.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
        >
          Browse products
        </Link>
      </Card>
    );
  }

  const deliverable =
    delivery !== null &&
    delivery.serviceable &&
    !delivery.needsQuote &&
    delivery.charge !== null;
  const deliveryCharge = deliverable ? Number(delivery.charge) : 0;
  const grandTotal = subtotal + deliveryCharge;
  const codAllowedHere = !delivery || delivery.codAllowed;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({ item_code: i.item_code, qty: i.qty })),
          customer_name: name,
          customer_phone: phone,
          shipping_address: address,
          shipping_pincode: pincode.trim(),
          customer_notes: notes,
          payment_method: paymentMethod,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Could not place your order.");
        if (data.needsQuote) setNeedsQuote(true);
        setSubmitting(false);
        return;
      }

      if (paymentMethod === "cod" || !data.redirectUrl) {
        clearCart();
        router.push(`/orders/${data.orderId}`);
        return;
      }

      clearCart();
      window.location.href = data.redirectUrl;
    } catch {
      setError("Network error during checkout. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        {pricingErrors.length > 0 && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <ul className="list-disc space-y-1 pl-4">
                {pricingErrors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Delivery details</h2>
          <p className="text-xs text-[var(--muted-foreground)]">
            Ordering as <strong>{userEmail}</strong> · Chhattisgarh delivery from
            493445
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">Full name *</span>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Customer / business name"
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">Phone number *</span>
              <Input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="space-y-1.5 text-sm sm:col-span-1">
              <span className="font-medium">Chhattisgarh pincode *</span>
              <Input
                required
                value={pincode}
                onChange={(e) =>
                  setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="493445"
                inputMode="numeric"
                maxLength={6}
              />
            </label>
            <div className="flex items-end sm:col-span-2">
              {loadingSummary && (
                <p className="text-xs text-[var(--muted-foreground)]">
                  Checking pincode &amp; live prices...
                </p>
              )}
              {!loadingSummary && delivery && deliverable && (
                <div className="flex items-center gap-1.5 text-sm text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {delivery.areaName ? `${delivery.areaName} — ` : ""}
                    {delivery.charge === 0
                      ? "Free delivery"
                      : `Delivery: ${formatINR(delivery.charge ?? 0)}`}
                  </span>
                </div>
              )}
              {!loadingSummary && delivery && !deliverable && (
                <div className="text-sm text-amber-900">
                  {delivery.reason}{" "}
                  <Link href="/cart" className="font-semibold underline">
                    Request a delivery quote
                  </Link>
                </div>
              )}
            </div>
          </div>

          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Full delivery address *</span>
            <Textarea
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/shop no., street, village/town, district, landmark"
            />
          </label>

          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">Order notes (optional)</span>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="GSTIN for bill, delivery timing, pack size note..."
              className="min-h-[70px]"
            />
          </label>
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Payment method</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                paymentMethod === "cod"
                  ? "border-[var(--primary)] bg-amber-50/60"
                  : "border-[var(--border)] bg-white"
              } ${!codAllowedHere ? "cursor-not-allowed opacity-50" : ""}`}
            >
              <input
                type="radio"
                name="payment_method"
                value="cod"
                disabled={!codAllowedHere}
                checked={paymentMethod === "cod"}
                onChange={() => setPaymentMethod("cod")}
                className="mt-1"
              />
              <div>
                <div className="flex items-center gap-1.5 font-semibold">
                  <Banknote className="h-4 w-4" aria-hidden="true" />
                  Cash on Delivery (COD)
                </div>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  {codAllowedHere
                    ? "Pay cash or UPI when your order arrives."
                    : "Not available for this pincode."}
                </p>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors ${
                paymentMethod === "phonepe"
                  ? "border-[var(--primary)] bg-amber-50/60"
                  : "border-[var(--border)] bg-white"
              } ${!phonePeEnabled ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <input
                type="radio"
                name="payment_method"
                value="phonepe"
                disabled={!phonePeEnabled}
                checked={paymentMethod === "phonepe"}
                onChange={() => setPaymentMethod("phonepe")}
                className="mt-1"
              />
              <div>
                <div className="flex items-center gap-1.5 font-semibold">
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  Online Payment (PhonePe)
                </div>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  {phonePeEnabled
                    ? "UPI, Card, Netbanking via PhonePe (Sandbox)."
                    : "Not configured yet — add PhonePe keys in .env.local."}
                </p>
              </div>
            </label>
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Order summary</h2>
          <ul className="divide-y divide-[var(--border)] text-sm">
            {pricedItems.map((item) => (
              <li key={item.product_id} className="flex justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <div className="font-medium leading-snug">{item.product_name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                    <span>
                      {item.qty} × {formatINR(item.unit_price)}
                    </span>
                    {item.bulk_tier_applied && (
                      <Badge variant="success">Bulk {item.bulk_tier_applied}+</Badge>
                    )}
                  </div>
                </div>
                <span className="shrink-0 font-semibold">
                  {formatINR(item.line_total)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="space-y-2 border-t border-[var(--border)] pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-[var(--muted-foreground)]">Subtotal</dt>
              <dd className="font-medium">{formatINR(subtotal)}</dd>
            </div>
            {totalWeightKg > 0 && (
              <div className="flex justify-between">
                <dt className="text-[var(--muted-foreground)]">Total weight</dt>
                <dd className="font-medium">{totalWeightKg} kg</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-[var(--muted-foreground)]">Delivery</dt>
              <dd className="font-medium">
                {deliverable
                  ? deliveryCharge === 0
                    ? "Free"
                    : formatINR(deliveryCharge)
                  : "Enter pincode"}
              </dd>
            </div>
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-bold">
              <dt>Total payable</dt>
              <dd>{formatINR(grandTotal)}</dd>
            </div>
          </dl>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-900">
              {error}
              {needsQuote && (
                <div className="mt-1">
                  <Link href="/cart" className="font-semibold underline">
                    Go to Cart to request a quote →
                  </Link>
                </div>
              )}
            </div>
          )}

          <Button
            type="submit"
            disabled={
              submitting ||
              loadingSummary ||
              pricingErrors.length > 0 ||
              !deliverable ||
              (paymentMethod === "cod" && !codAllowedHere)
            }
            className="w-full"
          >
            {submitting
              ? "Placing order..."
              : paymentMethod === "phonepe"
              ? `Pay ${formatINR(grandTotal)} with PhonePe`
              : `Place COD order (${formatINR(grandTotal)})`}
          </Button>

          <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--muted-foreground)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Server-verified prices &amp; atomic stock reservation
          </p>
        </Card>
      </div>
    </form>
  );
}
