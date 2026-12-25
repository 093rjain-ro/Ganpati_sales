"use client";

import { useState } from "react";
import Link from "next/link";
import { ShoppingCart, Check, Minus, Plus } from "lucide-react";
import { useCart } from "@/components/cart-provider";
import { formatINR } from "@/lib/products";
import { resolveUnitPrice, type PriceTier } from "@/lib/pricing";
import { Button } from "@/components/ui/button";

export function AddToCartButton({
  itemCode,
  name,
  basePrice,
  stockQty,
  imagePath,
  confirmPieceOrPack,
  tiers,
}: {
  itemCode: string;
  name: string;
  basePrice: number;
  stockQty: number;
  imagePath: string | null;
  confirmPieceOrPack: boolean;
  tiers: PriceTier[];
}) {
  const { addItem } = useCart();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const outOfStock = stockQty <= 0;
  const { unitPrice, appliedMinQty } = resolveUnitPrice(basePrice, qty, tiers);

  function handleAdd() {
    if (outOfStock) return;
    addItem({
      item_code: itemCode,
      name,
      qty,
      unit_price: unitPrice,
      image_path: imagePath,
      confirm_piece_or_pack: confirmPieceOrPack,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2500);
  }

  return (
    <div className="mt-auto space-y-3 pt-2">
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex h-12 items-center rounded-lg border border-[var(--border)] bg-white">
          <button
            type="button"
            disabled={outOfStock || qty <= 1}
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            className="flex h-full w-11 items-center justify-center rounded-l-lg text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-40"
            aria-label="Decrease quantity"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <input
            type="number"
            min={1}
            max={Math.max(1, stockQty)}
            disabled={outOfStock}
            value={qty}
            onChange={(e) => {
              const v = Math.floor(Number(e.target.value));
              if (!Number.isFinite(v) || v < 1) {
                setQty(1);
              } else {
                setQty(Math.min(stockQty, v));
              }
            }}
            className="h-full w-16 border-x border-[var(--border)] text-center text-base font-semibold outline-none"
            aria-label="Quantity"
          />
          <button
            type="button"
            disabled={outOfStock || qty >= stockQty}
            onClick={() => setQty((q) => Math.min(stockQty, q + 1))}
            className="flex h-full w-11 items-center justify-center rounded-r-lg text-[var(--foreground)] hover:bg-[var(--muted)] disabled:opacity-40"
            aria-label="Increase quantity"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <Button
          type="button"
          disabled={outOfStock}
          onClick={handleAdd}
          className="flex-1 min-w-[160px]"
        >
          {added ? (
            <>
              <Check className="h-5 w-5" aria-hidden="true" />
              Added to cart
            </>
          ) : (
            <>
              <ShoppingCart className="h-5 w-5" aria-hidden="true" />
              {outOfStock ? "Out of stock" : "Add to cart"}
            </>
          )}
        </Button>
      </div>

      {!outOfStock && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted-foreground)]">
          <span>
            {qty} × {formatINR(unitPrice)} ={" "}
            <strong className="text-[var(--foreground)]">
              {formatINR(unitPrice * qty)}
            </strong>
            {appliedMinQty ? ` (bulk ${appliedMinQty}+ price)` : ""}
          </span>
          <Link
            href="/cart"
            className="font-medium text-[var(--primary)] hover:underline"
          >
            Go to cart →
          </Link>
        </div>
      )}
    </div>
  );
}
