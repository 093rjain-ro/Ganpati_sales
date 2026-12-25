import type { SupabaseClient } from "@supabase/supabase-js";

export type PriceTier = {
  min_qty: number;
  unit_price: number;
};

export type CartItemInput = {
  item_code: string;
  qty: number;
};

export type PricedCartLine = {
  product_id: string;
  item_code: string;
  product_name: string;
  qty: number;
  available_stock: number;
  base_unit_price: number;
  unit_price: number;
  bulk_tier_applied: number | null;
  line_total: number;
  hsn_code: string | null;
  gst_rate: number | null;
  weight_kg: number;
  confirm_piece_or_pack: boolean;
  image_path: string | null;
};

export type PricedCart = {
  items: PricedCartLine[];
  subtotal: number;
  totalWeightKg: number;
  totalUnits: number;
  errors: string[];
};

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function resolveUnitPrice(
  basePrice: number,
  qty: number,
  tiers: PriceTier[]
): { unitPrice: number; appliedMinQty: number | null } {
  let bestUnitPrice = Number(basePrice);
  let appliedMinQty: number | null = null;

  const sorted = tiers
    .slice()
    .sort((a, b) => Number(a.min_qty) - Number(b.min_qty));

  for (const tier of sorted) {
    const minQty = Number(tier.min_qty);
    const tierPrice = Number(tier.unit_price);
    if (qty >= minQty && Number.isFinite(tierPrice) && tierPrice >= 0) {
      bestUnitPrice = tierPrice;
      appliedMinQty = minQty;
    }
  }

  return { unitPrice: roundCurrency(bestUnitPrice), appliedMinQty };
}

export function normalizeCartInput(raw: unknown): CartItemInput[] {
  if (!Array.isArray(raw)) return [];
  const merged = new Map<string, number>();
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as { item_code?: unknown; qty?: unknown };
    const code = String(obj.item_code ?? "").trim();
    const qty = Math.floor(Number(obj.qty));
    if (!code || code.length > 64 || !Number.isFinite(qty) || qty < 1) continue;
    merged.set(code, Math.min(9999, (merged.get(code) ?? 0) + qty));
  }
  return Array.from(merged.entries())
    .slice(0, 100)
    .map(([item_code, qty]) => ({ item_code, qty }));
}

export async function priceCartOnServer(
  supabase: SupabaseClient,
  rawItems: CartItemInput[]
): Promise<PricedCart> {
  if (rawItems.length === 0) {
    return { items: [], subtotal: 0, totalWeightKg: 0, totalUnits: 0, errors: [] };
  }

  const codes = rawItems.map((i) => i.item_code);
  const { data: productRows, error: prodErr } = await supabase
    .from("products")
    .select(
      "id, item_code, name, stock_qty, selling_price, hsn_code, gst_rate, weight_kg, confirm_piece_or_pack, image_path, is_active"
    )
    .in("item_code", codes);

  if (prodErr) throw prodErr;

  const byCode = new Map<
    string,
    {
      id: string;
      item_code: string;
      name: string;
      stock_qty: number;
      selling_price: number;
      hsn_code: string | null;
      gst_rate: number | null;
      weight_kg: number | null;
      confirm_piece_or_pack: boolean;
      image_path: string | null;
      is_active: boolean;
    }
  >();

  for (const p of productRows ?? []) {
    byCode.set(p.item_code, p);
  }

  const productIds = (productRows ?? []).map((p) => p.id);
  const tiersByProduct = new Map<string, PriceTier[]>();

  if (productIds.length > 0) {
    const { data: tierRows, error: tierErr } = await supabase
      .from("bulk_price_tiers")
      .select("product_id, min_qty, unit_price")
      .in("product_id", productIds);

    if (tierErr) throw tierErr;
    for (const t of tierRows ?? []) {
      const list = tiersByProduct.get(t.product_id) ?? [];
      list.push({ min_qty: Number(t.min_qty), unit_price: Number(t.unit_price) });
      tiersByProduct.set(t.product_id, list);
    }
  }

  const items: PricedCartLine[] = [];
  const errors: string[] = [];
  let subtotal = 0;
  let totalWeightKg = 0;
  let totalUnits = 0;

  for (const reqItem of rawItems) {
    const product = byCode.get(reqItem.item_code);
    if (!product || !product.is_active) {
      errors.push(`Item #${reqItem.item_code} is no longer available.`);
      continue;
    }

    const qty = reqItem.qty;
    if (product.stock_qty < qty) {
      errors.push(
        product.stock_qty <= 0
          ? `${product.name} is currently out of stock.`
          : `Only ${product.stock_qty} left for ${product.name} (you requested ${qty}).`
      );
    }

    const basePrice = roundCurrency(Number(product.selling_price));
    const tiers = tiersByProduct.get(product.id) ?? [];
    const { unitPrice, appliedMinQty } = resolveUnitPrice(basePrice, qty, tiers);
    const lineTotal = roundCurrency(unitPrice * qty);
    const weightKg = Math.max(0, Number(product.weight_kg ?? 0));

    items.push({
      product_id: product.id,
      item_code: product.item_code,
      product_name: product.name,
      qty,
      available_stock: product.stock_qty,
      base_unit_price: basePrice,
      unit_price: unitPrice,
      bulk_tier_applied: appliedMinQty,
      line_total: lineTotal,
      hsn_code: product.hsn_code,
      gst_rate: product.gst_rate === null ? null : Number(product.gst_rate),
      weight_kg: weightKg,
      confirm_piece_or_pack: Boolean(product.confirm_piece_or_pack),
      image_path: product.image_path,
    });

    subtotal += lineTotal;
    totalWeightKg += weightKg * qty;
    totalUnits += qty;
  }

  return {
    items,
    subtotal: roundCurrency(subtotal),
    totalWeightKg: Math.round((totalWeightKg + Number.EPSILON) * 1000) / 1000,
    totalUnits,
    errors,
  };
}
