import Link from "next/link";
import { TrackOrderClient } from "@/components/track-order-client";

export const metadata = {
  title: "Track Order · Ganpati Sales",
};

export default function TrackOrderPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Track your order</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Enter your order number and phone or email to check live status, or{" "}
            <Link href="/orders" className="text-[var(--primary)] hover:underline">
              sign in to view all orders
            </Link>
            .
          </p>
        </div>
      </div>

      <TrackOrderClient />
    </div>
  );
}
