import { CheckCircle2, Clock, PackageCheck, Truck, XCircle } from "lucide-react";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/lib/orders";

const STEPS: { key: OrderStatus; label: string }[] = [
  { key: "placed", label: "Placed" },
  { key: "confirmed", label: "Confirmed" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Delivered" },
];

function getStepIndex(status: OrderStatus): number {
  if (status === "placed") return 0;
  if (status === "confirmed") return 1;
  if (status === "packed") return 2;
  if (status === "shipped") return 3;
  if (status === "delivered") return 4;
  return -1;
}

export function OrderStatusTimeline({ status }: { status: OrderStatus }) {
  if (status === "cancelled" || status === "payment_failed") {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
        <XCircle className="h-5 w-5 shrink-0 text-[var(--destructive)]" aria-hidden="true" />
        <div>
          <div className="font-semibold">{ORDER_STATUS_LABEL[status]}</div>
          <div className="text-xs text-red-800">
            {status === "payment_failed"
              ? "Payment was not completed. Any reserved stock has been released."
              : "This order was cancelled."}
          </div>
        </div>
      </div>
    );
  }

  if (status === "pending_payment") {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        <Clock className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
        <div>
          <div className="font-semibold">Awaiting PhonePe payment</div>
          <div className="text-xs text-amber-900">
            Complete online payment within 20 minutes to confirm this order.
          </div>
        </div>
      </div>
    );
  }

  const activeIndex = getStepIndex(status);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-slate-50 p-4">
      <div className="grid grid-cols-5 gap-2">
        {STEPS.map((step, idx) => {
          const done = idx <= activeIndex;
          const isCurrent = idx === activeIndex;
          const Icon =
            step.key === "shipped"
              ? Truck
              : step.key === "packed"
              ? PackageCheck
              : CheckCircle2;
          return (
            <div key={step.key} className="flex flex-col items-center text-center">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-semibold ${
                  done
                    ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                    : "border-[var(--border)] bg-white text-slate-400"
                } ${isCurrent ? "ring-2 ring-[var(--primary)]/30" : ""}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <span
                className={`mt-1.5 text-xs ${
                  done ? "font-semibold text-[var(--foreground)]" : "text-[var(--muted-foreground)]"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
