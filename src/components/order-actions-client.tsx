"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";

export function OrderActionsClient({
  orderId,
  canCancel,
  canReturn,
}: {
  orderId: string;
  canCancel: boolean;
  canReturn: boolean;
}) {
  const router = useRouter();
  const [cancelReason, setCancelReason] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [busy, setBusy] = useState<"cancel" | "return" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!canCancel && !canReturn) return null;

  async function handleCancel() {
    if (!window.confirm("Cancel this order? Reserved stock will be released.")) {
      return;
    }
    setBusy("cancel");
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not cancel order.");
      } else {
        setMessage(
          data.refundPending
            ? "Order cancelled. Our team will process your refund shortly."
            : "Order cancelled and stock released."
        );
        router.refresh();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function handleReturn(e: React.FormEvent) {
    e.preventDefault();
    setBusy("return");
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: returnReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not submit return request.");
      } else {
        setMessage(
          "Return request sent! Our team will review and confirm pickup/receipt before refunding."
        );
        setReturnReason("");
        router.refresh();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="space-y-4 p-5">
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {error}
        </div>
      )}

      {canCancel && (
        <div className="space-y-3">
          <h2 className="text-base font-semibold">Cancel order</h2>
          <Textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Reason for cancellation (optional)"
            className="min-h-[70px]"
          />
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={busy !== null}
            onClick={handleCancel}
          >
            {busy === "cancel" ? "Cancelling..." : "Cancel order"}
          </Button>
        </div>
      )}

      {canReturn && (
        <form onSubmit={handleReturn} className="space-y-3">
          <h2 className="text-base font-semibold">Request a return</h2>
          <p className="text-xs text-[var(--muted-foreground)]">
            Returns are checked by our shop team before restocking and issuing a
            refund.
          </p>
          <Textarea
            required
            value={returnReason}
            onChange={(e) => setReturnReason(e.target.value)}
            placeholder="Tell us which item(s) and the reason for return..."
            className="min-h-[80px]"
          />
          <Button type="submit" variant="outline" size="sm" disabled={busy !== null}>
            {busy === "return" ? "Submitting..." : "Submit return request"}
          </Button>
        </form>
      )}
    </Card>
  );
}
