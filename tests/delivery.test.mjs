import test from "node:test";
import assert from "node:assert/strict";
import { evaluateDelivery, isValidPincode } from "../src/lib/delivery.ts";

const sampleRules = [
  {
    id: "r-free",
    name: "Free above ₹5000",
    rule_type: "free_above",
    zone: null,
    min_weight_kg: null,
    max_weight_kg: null,
    min_order_amount: 5000,
    charge: 0,
    priority: 10,
    is_active: true,
  },
  {
    id: "r-weight",
    name: "Heavy 10-50kg",
    rule_type: "weight",
    zone: null,
    min_weight_kg: 10,
    max_weight_kg: 50,
    min_order_amount: null,
    charge: 250,
    priority: 20,
    is_active: true,
  },
  {
    id: "r-zone",
    name: "Local zone",
    rule_type: "zone",
    zone: "local",
    min_weight_kg: null,
    max_weight_kg: null,
    min_order_amount: null,
    charge: 40,
    priority: 30,
    is_active: true,
  },
  {
    id: "r-flat",
    name: "State flat",
    rule_type: "flat",
    zone: null,
    min_weight_kg: null,
    max_weight_kg: null,
    min_order_amount: null,
    charge: 120,
    priority: 40,
    is_active: true,
  },
];

const localPin = {
  pincode: "493445",
  area_name: "Mahasamund / Local",
  zone: "local",
  is_serviceable: true,
  cod_allowed: true,
};

test("isValidPincode validates 6-digit pincodes", () => {
  assert.equal(isValidPincode("493445"), true);
  assert.equal(isValidPincode(" 492001 "), true);
  assert.equal(isValidPincode("49344"), false);
  assert.equal(isValidPincode("49344a"), false);
});

test("evaluateDelivery applies free_above > weight > zone > flat precedence", () => {
  // free_above wins
  const free = evaluateDelivery({
    pincode: "493445",
    pincodeRow: localPin,
    rules: sampleRules,
    subtotal: 5500,
    totalWeightKg: 25,
  });
  assert.equal(free.serviceable, true);
  assert.equal(free.charge, 0);
  assert.equal(free.ruleLabel, "Free above ₹5000");

  // weight rule wins over zone/flat
  const heavy = evaluateDelivery({
    pincode: "493445",
    pincodeRow: localPin,
    rules: sampleRules,
    subtotal: 1200,
    totalWeightKg: 15,
  });
  assert.equal(heavy.charge, 250);
  assert.equal(heavy.ruleLabel, "Heavy 10-50kg");

  // zone rule wins for local lightweight order
  const local = evaluateDelivery({
    pincode: "493445",
    pincodeRow: localPin,
    rules: sampleRules,
    subtotal: 500,
    totalWeightKg: 2,
  });
  assert.equal(local.charge, 40);
  assert.equal(local.codAllowed, true);

  // flat rule applies for other serviceable zone
  const state = evaluateDelivery({
    pincode: "492001",
    pincodeRow: { ...localPin, pincode: "492001", zone: "raipur", cod_allowed: false },
    rules: sampleRules,
    subtotal: 500,
    totalWeightKg: 2,
  });
  assert.equal(state.charge, 120);
  assert.equal(state.codAllowed, false);
});

test("evaluateDelivery requests manual quote when unserviceable or no rule matches", () => {
  const unknown = evaluateDelivery({
    pincode: "495001",
    pincodeRow: null,
    rules: sampleRules,
    subtotal: 500,
    totalWeightKg: 1,
  });
  assert.equal(unknown.serviceable, false);
  assert.equal(unknown.needsQuote, true);
  assert.equal(unknown.charge, null);

  const noRule = evaluateDelivery({
    pincode: "493445",
    pincodeRow: localPin,
    rules: [],
    subtotal: 500,
    totalWeightKg: 1,
  });
  assert.equal(noRule.serviceable, true);
  assert.equal(noRule.needsQuote, true);
  assert.equal(noRule.charge, null);
});
