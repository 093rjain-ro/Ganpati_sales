import type { SupabaseClient } from "@supabase/supabase-js";
import { roundCurrency } from "@/lib/pricing";

export type DeliveryRuleType = "flat" | "zone" | "weight" | "free_above";

export type DeliveryPincode = {
  pincode: string;
  area_name: string;
  zone: string;
  is_serviceable: boolean;
  cod_allowed: boolean;
  updated_at?: string;
};

export type DeliveryRule = {
  id: string;
  name: string;
  rule_type: DeliveryRuleType;
  zone: string | null;
  min_weight_kg: number | null;
  max_weight_kg: number | null;
  min_order_amount: number | null;
  charge: number;
  priority: number;
  is_active: boolean;
};

export type DeliveryEvaluation = {
  pincode: string;
  serviceable: boolean;
  codAllowed: boolean;
  zone: string | null;
  areaName: string | null;
  needsQuote: boolean;
  charge: number | null;
  ruleLabel: string | null;
  reason: string;
};

export function isValidPincode(value: string): boolean {
  return /^\d{6}$/.test(value.trim());
}

export function evaluateDelivery(params: {
  pincode: string;
  pincodeRow: DeliveryPincode | null;
  rules: DeliveryRule[];
  subtotal: number;
  totalWeightKg: number;
}): DeliveryEvaluation {
  const pincode = params.pincode.trim();
  const { pincodeRow, rules, subtotal, totalWeightKg } = params;

  if (!isValidPincode(pincode)) {
    return {
      pincode,
      serviceable: false,
      codAllowed: false,
      zone: null,
      areaName: null,
      needsQuote: true,
      charge: null,
      ruleLabel: null,
      reason: "Enter a valid 6-digit Chhattisgarh pincode.",
    };
  }

  if (!pincodeRow || !pincodeRow.is_serviceable) {
    return {
      pincode,
      serviceable: false,
      codAllowed: false,
      zone: pincodeRow?.zone ?? null,
      areaName: pincodeRow?.area_name ?? null,
      needsQuote: true,
      charge: null,
      ruleLabel: null,
      reason: pincodeRow
        ? `Delivery to ${pincode} is currently paused. You can request a delivery quote.`
        : `Pincode ${pincode} is not in our automatic Chhattisgarh delivery list yet. You can request a delivery quote.`,
    };
  }

  const activeRules = rules
    .filter((r) => r.is_active)
    .slice()
    .sort((a, b) => a.priority - b.priority);

  const normalizedZone = pincodeRow.zone.trim().toLowerCase();

  const matchesZone = (rule: DeliveryRule) => {
    if (!rule.zone || !rule.zone.trim()) return true;
    return rule.zone.trim().toLowerCase() === normalizedZone;
  };

  // 1) Free delivery threshold takes precedence when applicable
  const freeRule = activeRules.find(
    (r) =>
      r.rule_type === "free_above" &&
      matchesZone(r) &&
      subtotal >= Number(r.min_order_amount ?? 0)
  );
  if (freeRule) {
    return {
      pincode,
      serviceable: true,
      codAllowed: pincodeRow.cod_allowed,
      zone: pincodeRow.zone,
      areaName: pincodeRow.area_name,
      needsQuote: false,
      charge: 0,
      ruleLabel: freeRule.name,
      reason: `Free delivery applied (${freeRule.name}).`,
    };
  }

  // 2) Weight-based rules
  const weightRule = activeRules.find((r) => {
    if (r.rule_type !== "weight") return false;
    if (!matchesZone(r)) return false;
    const minW = r.min_weight_kg === null ? 0 : Number(r.min_weight_kg);
    const maxW = r.max_weight_kg === null ? Infinity : Number(r.max_weight_kg);
    const minAmt = r.min_order_amount === null ? 0 : Number(r.min_order_amount);
    return totalWeightKg >= minW && totalWeightKg <= maxW && subtotal >= minAmt;
  });
  if (weightRule) {
    const charge = roundCurrency(Number(weightRule.charge));
    return {
      pincode,
      serviceable: true,
      codAllowed: pincodeRow.cod_allowed,
      zone: pincodeRow.zone,
      areaName: pincodeRow.area_name,
      needsQuote: false,
      charge,
      ruleLabel: weightRule.name,
      reason: `Delivery charge from rule: ${weightRule.name}.`,
    };
  }

  // 3) Zone-based rules
  const zoneRule = activeRules.find((r) => {
    if (r.rule_type !== "zone") return false;
    if (!r.zone || r.zone.trim().toLowerCase() !== normalizedZone) return false;
    const minAmt = r.min_order_amount === null ? 0 : Number(r.min_order_amount);
    return subtotal >= minAmt;
  });
  if (zoneRule) {
    const charge = roundCurrency(Number(zoneRule.charge));
    return {
      pincode,
      serviceable: true,
      codAllowed: pincodeRow.cod_allowed,
      zone: pincodeRow.zone,
      areaName: pincodeRow.area_name,
      needsQuote: false,
      charge,
      ruleLabel: zoneRule.name,
      reason: `Zone delivery (${pincodeRow.zone}): ${zoneRule.name}.`,
    };
  }

  // 4) Flat fallback rule
  const flatRule = activeRules.find((r) => {
    if (r.rule_type !== "flat") return false;
    const minAmt = r.min_order_amount === null ? 0 : Number(r.min_order_amount);
    return subtotal >= minAmt;
  });
  if (flatRule) {
    const charge = roundCurrency(Number(flatRule.charge));
    return {
      pincode,
      serviceable: true,
      codAllowed: pincodeRow.cod_allowed,
      zone: pincodeRow.zone,
      areaName: pincodeRow.area_name,
      needsQuote: false,
      charge,
      ruleLabel: flatRule.name,
      reason: `Flat delivery charge: ${flatRule.name}.`,
    };
  }

  // 5) No matching rule -> manual quote
  return {
    pincode,
    serviceable: true,
    codAllowed: pincodeRow.cod_allowed,
    zone: pincodeRow.zone,
    areaName: pincodeRow.area_name,
    needsQuote: true,
    charge: null,
    ruleLabel: null,
    reason:
      "No automatic delivery charge rule matched this pincode and order size. Please send a delivery quote request and we will confirm the charge.",
  };
}

export async function calculateDeliveryForServer(
  supabase: SupabaseClient,
  pincode: string,
  subtotal: number,
  totalWeightKg: number
): Promise<DeliveryEvaluation> {
  const cleanPincode = pincode.trim();
  if (!isValidPincode(cleanPincode)) {
    return evaluateDelivery({
      pincode: cleanPincode,
      pincodeRow: null,
      rules: [],
      subtotal,
      totalWeightKg,
    });
  }

  const [pinRes, rulesRes] = await Promise.all([
    supabase
      .from("delivery_pincodes")
      .select("pincode, area_name, zone, is_serviceable, cod_allowed")
      .eq("pincode", cleanPincode)
      .maybeSingle(),
    supabase
      .from("delivery_rules")
      .select(
        "id, name, rule_type, zone, min_weight_kg, max_weight_kg, min_order_amount, charge, priority, is_active"
      )
      .eq("is_active", true)
      .order("priority", { ascending: true }),
  ]);

  if (pinRes.error) throw pinRes.error;
  if (rulesRes.error) throw rulesRes.error;

  return evaluateDelivery({
    pincode: cleanPincode,
    pincodeRow: (pinRes.data as DeliveryPincode | null) ?? null,
    rules: (rulesRes.data as DeliveryRule[]) ?? [],
    subtotal,
    totalWeightKg,
  });
}
