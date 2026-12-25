import test from "node:test";
import assert from "node:assert/strict";
import {
  LATE_PAYMENT_FLAG,
  PHONEPE_EXPIRY_MINUTES,
  isLatePaymentReviewNeeded,
  reconcilePhonePeOrder,
} from "../src/lib/phonepe-expiry.ts";
import { PHONEPE_EXPIRE_AFTER_SECONDS } from "../src/lib/phonepe.ts";

function createFakeStore() {
  const paidCalls = [];
  const releaseCalls = [];
  const failedCalls = [];
  let stockReserved = true;

  return {
    paidCalls,
    releaseCalls,
    failedCalls,
    setStockReserved(val) {
      stockReserved = val;
    },
    store: {
      async markPaid(orderId, patch) {
        paidCalls.push({ orderId, patch });
      },
      async releaseStock(orderId) {
        releaseCalls.push(orderId);
        if (!stockReserved) return false;
        stockReserved = false;
        return true;
      },
      async markFailed(orderId, patch) {
        failedCalls.push({ orderId, patch });
      },
    },
  };
}

function makeOrder(overrides = {}) {
  return {
    id: "ord-1",
    order_number: "GS-01001",
    phonepe_merchant_transaction_id: "GS1700000000001",
    payment_status: "pending",
    order_status: "pending_payment",
    stock_reserved: true,
    admin_notes: null,
    ...overrides,
  };
}

test("PhonePe expireAfter is set to exactly 20 minutes (1200 seconds)", () => {
  assert.equal(PHONEPE_EXPIRE_AFTER_SECONDS, 20 * 60);
  assert.equal(PHONEPE_EXPIRY_MINUTES, 20);
});

test("COMPLETED: marks order paid & confirmed without releasing stock", async () => {
  const fake = createFakeStore();
  let statusChecks = 0;

  const result = await reconcilePhonePeOrder({
    order: makeOrder(),
    checkStatus: async (merchantOrderId) => {
      statusChecks += 1;
      assert.equal(merchantOrderId, "GS1700000000001");
      return { state: "COMPLETED", transactionId: "PP_TXN_123" };
    },
    store: fake.store,
    nowIso: "2026-12-25T12:00:00.000Z",
  });

  assert.equal(statusChecks, 1);
  assert.equal(result.outcome, "marked_paid");
  assert.equal(fake.releaseCalls.length, 0);
  assert.equal(fake.failedCalls.length, 0);
  assert.equal(fake.paidCalls.length, 1);
  assert.equal(fake.paidCalls[0].patch.payment_status, "paid");
  assert.equal(fake.paidCalls[0].patch.order_status, "confirmed");
  assert.equal(fake.paidCalls[0].patch.phonepe_transaction_id, "PP_TXN_123");
  assert.equal(fake.paidCalls[0].patch.admin_notes, undefined);
});

test("FAILED: releases stock atomically and marks payment_failed", async () => {
  const fake = createFakeStore();

  const result = await reconcilePhonePeOrder({
    order: makeOrder(),
    checkStatus: async () => ({ state: "FAILED", transactionId: null }),
    store: fake.store,
  });

  assert.equal(result.outcome, "released_failed");
  assert.equal(result.stockReleased, true);
  assert.equal(fake.paidCalls.length, 0);
  assert.deepEqual(fake.releaseCalls, ["ord-1"]);
  assert.equal(fake.failedCalls.length, 1);
  assert.equal(fake.failedCalls[0].patch.payment_status, "failed");
  assert.equal(fake.failedCalls[0].patch.order_status, "payment_failed");

  // Re-running on an already-released order must not release stock twice
  const second = await reconcilePhonePeOrder({
    order: makeOrder({ stock_reserved: false }),
    checkStatus: async () => ({ state: "FAILED", transactionId: null }),
    store: fake.store,
  });
  assert.equal(second.outcome, "released_failed");
  assert.equal(second.stockReleased, false);
});

test("PENDING: keeps stock reserved and leaves status unchanged for retry", async () => {
  const fake = createFakeStore();

  const result = await reconcilePhonePeOrder({
    order: makeOrder(),
    checkStatus: async () => ({ state: "PENDING", transactionId: null }),
    store: fake.store,
  });

  assert.equal(result.outcome, "kept_pending");
  assert.equal(fake.paidCalls.length, 0);
  assert.equal(fake.releaseCalls.length, 0);
  assert.equal(fake.failedCalls.length, 0);
});

test("API error: keeps stock reserved and leaves status unchanged for retry", async () => {
  const fake = createFakeStore();

  const result = await reconcilePhonePeOrder({
    order: makeOrder(),
    checkStatus: async () => {
      throw new Error("PhonePe 503 Service Unavailable");
    },
    store: fake.store,
  });

  assert.equal(result.outcome, "kept_error");
  assert.match(result.error, /503/);
  assert.equal(fake.paidCalls.length, 0);
  assert.equal(fake.releaseCalls.length, 0);
  assert.equal(fake.failedCalls.length, 0);
});

test("COMPLETED on already-released order: marks paid and flags admin for refund or restock", async () => {
  const fake = createFakeStore();
  fake.setStockReserved(false);

  const result = await reconcilePhonePeOrder({
    order: makeOrder({
      order_status: "payment_failed",
      payment_status: "failed",
      stock_reserved: false,
      admin_notes: "Previous note",
    }),
    checkStatus: async () => ({ state: "COMPLETED", transactionId: "PP_TXN_LATE" }),
    store: fake.store,
    nowIso: "2026-12-25T12:30:00.000Z",
  });

  assert.equal(result.outcome, "marked_paid_late_flagged");
  assert.equal(fake.releaseCalls.length, 0);
  assert.equal(fake.paidCalls.length, 1);

  const patch = fake.paidCalls[0].patch;
  assert.equal(patch.payment_status, "paid");
  assert.equal(patch.order_status, "confirmed");
  assert.equal(patch.phonepe_transaction_id, "PP_TXN_LATE");
  assert.ok(patch.admin_notes?.includes(LATE_PAYMENT_FLAG));
  assert.ok(patch.admin_notes?.includes("refund"));
  assert.ok(patch.admin_notes?.includes("Previous note"));
  assert.equal(
    isLatePaymentReviewNeeded({
      payment_status: patch.payment_status,
      order_status: patch.order_status,
      stock_reserved: false,
      admin_notes: patch.admin_notes,
    }),
    true
  );
});
