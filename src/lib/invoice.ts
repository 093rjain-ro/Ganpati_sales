import { roundCurrency } from "./pricing.ts";
import type { OrderItem, OrderRecord } from "./orders";

export type InvoiceShopInfo = {
  shop_name: string;
  shop_pincode: string;
  gstin: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
};

export type InvoiceLine = {
  item_code: string;
  product_name: string;
  hsn_code: string | null;
  qty: number;
  unit_price: number;
  line_total: number;
  gst_rate: number;
  taxable_value: number;
  cgst_rate: number;
  cgst_amount: number;
  sgst_rate: number;
  sgst_amount: number;
  total_tax: number;
};

export type InvoiceData = {
  isGstInvoice: boolean;
  invoiceTitle: string;
  lines: InvoiceLine[];
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  taxTotal: number;
  itemsGrossTotal: number;
  deliveryCharge: number;
  grandTotal: number;
};

/**
 * Computes HSN & GST (CGST + SGST for intra-state Chhattisgarh delivery)
 * from order items. Catalog unit_price is treated as GST-inclusive when gst_rate > 0.
 */
export function computeInvoiceData(
  order: Pick<OrderRecord, "subtotal" | "delivery_charge" | "total_amount" | "order_items">,
  shop: InvoiceShopInfo
): InvoiceData {
  const rawItems: OrderItem[] = order.order_items ?? [];
  const hasGstin = Boolean(shop.gstin && shop.gstin.trim().length > 0);

  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let itemsGrossTotal = 0;

  const lines: InvoiceLine[] = rawItems.map((item) => {
    const lineGross = roundCurrency(Number(item.line_total));
    const gstRate =
      item.gst_rate !== null && item.gst_rate !== undefined && Number(item.gst_rate) > 0
        ? Number(item.gst_rate)
        : 0;

    let taxable = lineGross;
    let totalTax = 0;
    let cgst = 0;
    let sgst = 0;

    if (gstRate > 0) {
      taxable = roundCurrency(lineGross / (1 + gstRate / 100));
      totalTax = roundCurrency(lineGross - taxable);
      cgst = roundCurrency(totalTax / 2);
      sgst = roundCurrency(totalTax - cgst);
    }

    taxableTotal += taxable;
    cgstTotal += cgst;
    sgstTotal += sgst;
    itemsGrossTotal += lineGross;

    return {
      item_code: item.item_code,
      product_name: item.product_name,
      hsn_code: item.hsn_code || null,
      qty: Number(item.qty),
      unit_price: roundCurrency(Number(item.unit_price)),
      line_total: lineGross,
      gst_rate: gstRate,
      taxable_value: taxable,
      cgst_rate: roundCurrency(gstRate / 2),
      cgst_amount: cgst,
      sgst_rate: roundCurrency(gstRate / 2),
      sgst_amount: sgst,
      total_tax: totalTax,
    };
  });

  const hasAnyGstRate = lines.some((l) => l.gst_rate > 0);
  const isGstInvoice = hasGstin || hasAnyGstRate;

  return {
    isGstInvoice,
    invoiceTitle: hasGstin ? "Tax Invoice" : "Order Invoice / Bill of Supply",
    lines,
    taxableTotal: roundCurrency(taxableTotal),
    cgstTotal: roundCurrency(cgstTotal),
    sgstTotal: roundCurrency(sgstTotal),
    taxTotal: roundCurrency(cgstTotal + sgstTotal),
    itemsGrossTotal: roundCurrency(itemsGrossTotal),
    deliveryCharge: roundCurrency(Number(order.delivery_charge)),
    grandTotal: roundCurrency(Number(order.total_amount)),
  };
}
