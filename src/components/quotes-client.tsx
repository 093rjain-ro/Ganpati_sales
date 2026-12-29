"use client";

import { useState, type FormEvent } from "react";
import { Loader2, Send } from "lucide-react";
import { formatINR } from "@/lib/products";
import { useCart } from "@/components/cart-provider";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

export type CustomerQuoteRow = {
  id: string;
  quote_type: "delivery" | "bulk";
  pincode: string;
  items_summary: Array<{
    item_code: string;
    name: string;
    qty: number;
    unit_price: number;
    line_total: number;
  }>;
  requested_items_text: string | null;
  subtotal_estimate: number;
  notes: string | null;
  status: "open" | "quoted" | "closed";
  quoted_charge: number | null;
  quoted_total: number | null;
  admin_note: string | null;
  created_at: string;
};

export function QuotesClient({
  initialType,
  initialItemText,
  initialQuotes,
  userEmail,
  isSignedIn,
}: {
  initialType: "bulk" | "delivery";
  initialItemText: string;
  initialQuotes: CustomerQuoteRow[];
  userEmail: string;
  isSignedIn: boolean;
}) {
  const { items: cartItems } = useCart();
  const [quoteType, setQuoteType] = useState<"bulk" | "delivery">(initialType);
  const [includeCart, setIncludeCart] = useState(cartItems.length > 0);
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(userEmail);
  const [pincode, setPincode] = useState("");
  const [address, setAddress] = useState("");
  const [requestedItemsText, setRequestedItemsText] = useState(initialItemText);
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<CustomerQuoteRow[]>(initialQuotes);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessId(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/delivery/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quote_type: quoteType,
          customer_name: customerName,
          phone,
          email,
          pincode,
          address,
          requested_items_text: requestedItemsText,
          notes,
          items: includeCart ? cartItems : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not submit your quote request.");
        return;
      }
      setSuccessId(data.id);
      setRequestedItemsText("");
      setNotes("");

      if (isSignedIn) {
        const refresh = await fetch("/api/delivery/quote");
        if (refresh.ok) {
          const r = await refresh.json();
          setQuotes((r.quotes ?? []) as CustomerQuoteRow[]);
        }
      }
    } catch {
      setError("Network error while sending quote request.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="mb-4 flex flex-wrap gap-2">
          <Button
            type="button"
            variant={quoteType === "bulk" ? "default" : "outline"}
            onClick={() => setQuoteType("bulk")}
          >
            Bulk order quote
          </Button>
          <Button
            type="button"
            variant={quoteType === "delivery" ? "default" : "outline"}
            onClick={() => setQuoteType("delivery")}
          >
            Delivery charge quote
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="q-name">
                Your name *
              </label>
              <Input
                id="q-name"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Full name or shop/company name"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="q-phone">
                Phone / WhatsApp *
              </label>
              <Input
                id="q-phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="q-email">
                Email
              </label>
              <Input
                id="q-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium" htmlFor="q-pincode">
                Delivery pincode (Chhattisgarh) *
              </label>
              <Input
                id="q-pincode"
                required
                inputMode="numeric"
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="e.g. 493445"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="q-address">
              Delivery address / town
            </label>
            <Input
              id="q-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Village, town, or street address"
            />
          </div>

          {cartItems.length > 0 && (
            <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-slate-50 px-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={includeCart}
                onChange={(e) => setIncludeCart(e.target.checked)}
                className="h-4 w-4"
              />
              <span>
                Attach my current cart ({cartItems.length} item line
                {cartItems.length === 1 ? "" : "s"})
              </span>
            </label>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="q-items">
              Items &amp; quantities {quoteType === "bulk" ? "(required if cart empty)" : "(optional)"}
            </label>
            <Textarea
              id="q-items"
              rows={3}
              value={requestedItemsText}
              onChange={(e) => setRequestedItemsText(e.target.value)}
              placeholder="Example: #4 Cherish 10 amp switch x 200 pcs, #10 12m plate creta x 50 pcs"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium" htmlFor="q-notes">
              Extra notes (GST billing, timeline, transport preference)
            </label>
            <Textarea
              id="q-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any delivery timing or GST invoice notes"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {error}
            </div>
          )}

          {successId && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              Quote request sent (Ref: <code className="font-mono">{successId.slice(0, 8)}</code>).
              Our team will reply with pricing and delivery details.
            </div>
          )}

          <Button type="submit" disabled={submitting} className="gap-2">
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            Send quote request
          </Button>
        </form>
      </Card>

      {isSignedIn && (
        <Card className="space-y-4 p-6">
          <h2 className="text-lg font-semibold">My quote requests ({quotes.length})</h2>
          {quotes.length === 0 ? (
            <p className="text-sm text-[var(--muted-foreground)]">
              No quote requests submitted under your account yet.
            </p>
          ) : (
            <div className="space-y-3">
              {quotes.map((q) => (
                <div
                  key={q.id}
                  className="space-y-1.5 rounded-lg border border-[var(--border)] p-4 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">
                        {q.quote_type === "bulk" ? "Bulk quote" : "Delivery quote"}
                      </Badge>
                      <Badge
                        variant={
                          q.status === "quoted"
                            ? "success"
                            : q.status === "open"
                            ? "warning"
                            : "default"
                        }
                      >
                        {q.status}
                      </Badge>
                      <span className="font-mono text-xs">{q.pincode}</span>
                    </div>
                    <span className="text-xs text-[var(--muted-foreground)]">
                      {new Date(q.created_at).toLocaleString("en-IN")}
                    </span>
                  </div>

                  {q.requested_items_text && (
                    <p className="text-xs text-[var(--foreground)]">
                      Items: {q.requested_items_text}
                    </p>
                  )}
                  {q.subtotal_estimate > 0 && (
                    <p className="text-xs text-[var(--muted-foreground)]">
                      Cart estimate: {formatINR(q.subtotal_estimate)}
                    </p>
                  )}
                  {(q.quoted_charge !== null || q.quoted_total !== null || q.admin_note) && (
                    <div className="mt-2 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                      {q.quoted_total !== null && (
                        <div>
                          <strong>Quoted items total:</strong> {formatINR(q.quoted_total)}
                        </div>
                      )}
                      {q.quoted_charge !== null && (
                        <div>
                          <strong>Quoted delivery charge:</strong>{" "}
                          {formatINR(q.quoted_charge)}
                        </div>
                      )}
                      {q.admin_note && <div>Note from Ganpati Sales: {q.admin_note}</div>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
