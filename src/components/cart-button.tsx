"use client";

import Link from "next/link";
import { ShoppingCart } from "lucide-react";
import { useCart } from "@/components/cart-provider";

export function CartButton() {
  const { totalUnits, hydrated } = useCart();

  return (
    <Link
      href="/cart"
      className="relative inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-3.5 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--muted)]"
      aria-label={`Cart with ${hydrated ? totalUnits : 0} items`}
    >
      <ShoppingCart className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="hidden sm:inline">Cart</span>
      {hydrated && totalUnits > 0 && (
        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-xs font-semibold text-white">
          {totalUnits > 99 ? "99+" : totalUnits}
        </span>
      )}
    </Link>
  );
}
