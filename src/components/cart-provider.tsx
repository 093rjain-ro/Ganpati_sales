"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

export type CartItem = {
  item_code: string;
  name: string;
  qty: number;
  unit_price: number;
  image_path: string | null;
  confirm_piece_or_pack?: boolean;
};

type CartContextValue = {
  items: CartItem[];
  hydrated: boolean;
  totalUnits: number;
  addItem: (item: CartItem) => void;
  updateQty: (itemCode: string, qty: number) => void;
  removeItem: (itemCode: string) => void;
  clearCart: () => void;
};

const STORAGE_KEY = "ganpati_sales_cart_v1";

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setItems(
            parsed
              .filter(
                (x): x is CartItem =>
                  Boolean(x) &&
                  typeof x.item_code === "string" &&
                  typeof x.name === "string" &&
                  Number.isFinite(Number(x.qty)) &&
                  Number(x.qty) >= 1
              )
              .map((x) => ({
                item_code: x.item_code,
                name: x.name,
                qty: Math.min(9999, Math.floor(Number(x.qty))),
                unit_price: Number(x.unit_price) || 0,
                image_path: typeof x.image_path === "string" ? x.image_path : null,
                confirm_piece_or_pack: Boolean(x.confirm_piece_or_pack),
              }))
          );
        }
      }
    } catch {
      // Ignore corrupt local storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, hydrated]);

  const addItem = useCallback((incoming: CartItem) => {
    const qtyToAdd = Math.max(1, Math.floor(Number(incoming.qty) || 1));
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.item_code === incoming.item_code);
      if (idx === -1) {
        return [...prev, { ...incoming, qty: Math.min(9999, qtyToAdd) }];
      }
      const next = prev.slice();
      next[idx] = {
        ...next[idx],
        name: incoming.name,
        unit_price: incoming.unit_price,
        image_path: incoming.image_path,
        confirm_piece_or_pack: incoming.confirm_piece_or_pack,
        qty: Math.min(9999, next[idx].qty + qtyToAdd),
      };
      return next;
    });
  }, []);

  const updateQty = useCallback((itemCode: string, qty: number) => {
    const clean = Math.floor(Number(qty));
    setItems((prev) => {
      if (!Number.isFinite(clean) || clean <= 0) {
        return prev.filter((i) => i.item_code !== itemCode);
      }
      return prev.map((i) =>
        i.item_code === itemCode ? { ...i, qty: Math.min(9999, clean) } : i
      );
    });
  }, []);

  const removeItem = useCallback((itemCode: string) => {
    setItems((prev) => prev.filter((i) => i.item_code !== itemCode));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalUnits = items.reduce((sum, i) => sum + i.qty, 0);

  return (
    <CartContext.Provider
      value={{ items, hydrated, totalUnits, addItem, updateQty, removeItem, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider");
  }
  return ctx;
}
