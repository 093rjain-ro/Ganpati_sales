type TierInput = { min_qty?: unknown; unit_price?: unknown };

export function parseBulkTiers(raw: unknown): {
  tiers: { min_qty: number; unit_price: number }[];
  error?: string;
} {
  if (raw === undefined || raw === null) return { tiers: [] };
  if (!Array.isArray(raw)) {
    return { tiers: [], error: "Bulk price tiers must be a list." };
  }
  const seen = new Set<number>();
  const tiers: { min_qty: number; unit_price: number }[] = [];
  for (const item of raw as TierInput[]) {
    const qty = Number(item?.min_qty);
    const price = Number(item?.unit_price);
    if (!Number.isInteger(qty) || qty < 2) {
      return {
        tiers: [],
        error: "Each bulk price tier needs a minimum quantity of 2 or more.",
      };
    }
    if (!Number.isFinite(price) || price < 0) {
      return {
        tiers: [],
        error: "Each bulk price tier needs a valid price (0 or higher).",
      };
    }
    if (seen.has(qty)) {
      return {
        tiers: [],
        error: `Duplicate bulk tier for minimum quantity ${qty}. Remove the extra row.`,
      };
    }
    seen.add(qty);
    tiers.push({ min_qty: qty, unit_price: price });
  }
  tiers.sort((a, b) => a.min_qty - b.min_qty);
  return { tiers };
}
