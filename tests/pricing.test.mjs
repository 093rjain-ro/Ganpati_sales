import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeCartInput,
  priceCartOnServer,
  resolveUnitPrice,
  roundCurrency,
} from "../src/lib/pricing.ts";

function createMockSupabase({ products, tiers }) {
  return {
    from(table) {
      return {
        select() {
          return {
            in(col, values) {
              if (table === "products") {
                const rows = products.filter((p) => values.includes(p[col]));
                return Promise.resolve({ data: rows, error: null });
              }
              if (table === "bulk_price_tiers") {
                const rows = tiers.filter((t) => values.includes(t[col]));
                return Promise.resolve({ data: rows, error: null });
              }
              return Promise.resolve({ data: [], error: null });
            },
          };
        },
      };
    },
  };
}

test("roundCurrency rounds cleanly to 2 decimal places", () => {
  assert.equal(roundCurrency(19.999), 20);
  assert.equal(roundCurrency(10.005), 10.01);
  assert.equal(roundCurrency(25.2 * 3), 75.6);
});

test("resolveUnitPrice picks the highest matching bulk tier", () => {
  const tiers = [
    { min_qty: 50, unit_price: 18 },
    { min_qty: 10, unit_price: 22 },
  ];

  assert.deepEqual(resolveUnitPrice(25, 1, tiers), {
    unitPrice: 25,
    appliedMinQty: null,
  });
  assert.deepEqual(resolveUnitPrice(25, 10, tiers), {
    unitPrice: 22,
    appliedMinQty: 10,
  });
  assert.deepEqual(resolveUnitPrice(25, 49, tiers), {
    unitPrice: 22,
    appliedMinQty: 10,
  });
  assert.deepEqual(resolveUnitPrice(25, 50, tiers), {
    unitPrice: 18,
    appliedMinQty: 50,
  });
});

test("normalizeCartInput merges duplicates, drops invalid qty, and caps qty at 9999", () => {
  const normalized = normalizeCartInput([
    { item_code: " 10 ", qty: 3 },
    { item_code: "10", qty: 2.9 },
    { item_code: "11", qty: 0 },
    { item_code: "12", qty: -5 },
    { item_code: "", qty: 4 },
    { item_code: "13", qty: 20000 },
  ]);

  assert.deepEqual(normalized, [
    { item_code: "10", qty: 5 },
    { item_code: "13", qty: 9999 },
  ]);
});

test("priceCartOnServer computes bulk tiers, totals, weight, and stock errors", async () => {
  const supabase = createMockSupabase({
    products: [
      {
        id: "p1",
        item_code: "4",
        name: "10A Switch",
        stock_qty: 50,
        selling_price: 25.2,
        hsn_code: "8536",
        gst_rate: 18,
        weight_kg: 0.05,
        confirm_piece_or_pack: false,
        image_path: null,
        is_active: true,
      },
      {
        id: "p2",
        item_code: "99",
        name: "Metal Box",
        stock_qty: 2,
        selling_price: 100,
        hsn_code: "7326",
        gst_rate: 18,
        weight_kg: 0.5,
        confirm_piece_or_pack: false,
        image_path: null,
        is_active: true,
      },
      {
        id: "p3",
        item_code: "100",
        name: "Hidden Item",
        stock_qty: 10,
        selling_price: 50,
        hsn_code: null,
        gst_rate: null,
        weight_kg: 0,
        confirm_piece_or_pack: false,
        image_path: null,
        is_active: false,
      },
    ],
    tiers: [{ product_id: "p1", min_qty: 10, unit_price: 20 }],
  });

  const result = await priceCartOnServer(supabase, [
    { item_code: "4", qty: 12 },
    { item_code: "99", qty: 5 },
    { item_code: "100", qty: 1 },
  ]);

  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].unit_price, 20);
  assert.equal(result.items[0].bulk_tier_applied, 10);
  assert.equal(result.items[0].line_total, 240);
  assert.equal(result.subtotal, 740);
  assert.equal(result.totalWeightKg, 3.1);
  assert.equal(result.totalUnits, 17);
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0], /Only 2 left/);
  assert.match(result.errors[1], /no longer available/);
});
