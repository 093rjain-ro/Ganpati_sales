import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { canCustomerCancel, canCustomerRequestReturn } from "../src/lib/orders.ts";
import { computeInvoiceData } from "../src/lib/invoice.ts";
import { verifyPhonePeWebhookAuth } from "../src/lib/phonepe.ts";

test("customer cancel and return eligibility rules", () => {
  assert.equal(canCustomerCancel("pending_payment"), true);
  assert.equal(canCustomerCancel("placed"), true);
  assert.equal(canCustomerCancel("confirmed"), true);
  assert.equal(canCustomerCancel("packed"), false);
  assert.equal(canCustomerCancel("shipped"), false);
  assert.equal(canCustomerCancel("delivered"), false);

  assert.equal(
    canCustomerRequestReturn({ order_status: "delivered", return_status: "none" }),
    true
  );
  assert.equal(
    canCustomerRequestReturn({ order_status: "delivered", return_status: "requested" }),
    false
  );
  assert.equal(
    canCustomerRequestReturn({ order_status: "shipped", return_status: "none" }),
    false
  );
});

test("computeInvoiceData splits GST-inclusive line items into taxable + CGST + SGST", () => {
  const invoice = computeInvoiceData(
    {
      subtotal: 118,
      delivery_charge: 40,
      total_amount: 158,
      order_items: [
        {
          id: "oi-1",
          order_id: "ord-1",
          product_id: "p1",
          item_code: "4",
          product_name: "10A Switch",
          qty: 1,
          base_unit_price: 118,
          unit_price: 118,
          line_total: 118,
          hsn_code: "8536",
          gst_rate: 18,
          weight_kg: 0.1,
        },
      ],
    },
    {
      shop_name: "Ganpati Sales",
      shop_pincode: "493445",
      gstin: "22AAAAA0000A1Z5",
      address: "Main Road",
      phone: "9999999999",
      email: "shop@example.com",
    }
  );

  assert.equal(invoice.isGstInvoice, true);
  assert.equal(invoice.invoiceTitle, "Tax Invoice");
  assert.equal(invoice.taxableTotal, 100);
  assert.equal(invoice.cgstTotal, 9);
  assert.equal(invoice.sgstTotal, 9);
  assert.equal(invoice.taxTotal, 18);
  assert.equal(invoice.deliveryCharge, 40);
  assert.equal(invoice.grandTotal, 158);
});

test("verifyPhonePeWebhookAuth validates SHA256 username:password header", () => {
  const prevUser = process.env.PHONEPE_WEBHOOK_USERNAME;
  const prevPass = process.env.PHONEPE_WEBHOOK_PASSWORD;
  process.env.PHONEPE_WEBHOOK_USERNAME = "ganpati_hook";
  process.env.PHONEPE_WEBHOOK_PASSWORD = "secret_password_123";

  try {
    const validHash = crypto
      .createHash("sha256")
      .update("ganpati_hook:secret_password_123")
      .digest("hex");

    assert.equal(verifyPhonePeWebhookAuth(validHash), true);
    assert.equal(verifyPhonePeWebhookAuth(`SHA256 ${validHash.toUpperCase()}`), true);
    assert.equal(verifyPhonePeWebhookAuth("deadbeef"), false);
    assert.equal(verifyPhonePeWebhookAuth(null), false);
  } finally {
    if (prevUser === undefined) delete process.env.PHONEPE_WEBHOOK_USERNAME;
    else process.env.PHONEPE_WEBHOOK_USERNAME = prevUser;
    if (prevPass === undefined) delete process.env.PHONEPE_WEBHOOK_PASSWORD;
    else process.env.PHONEPE_WEBHOOK_PASSWORD = prevPass;
  }
});
