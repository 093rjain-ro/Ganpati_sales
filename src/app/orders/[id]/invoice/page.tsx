import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUserWithRole } from "@/lib/auth";
import { formatINR, isSupabaseConfigured } from "@/lib/products";
import { PAYMENT_STATUS_LABEL, type OrderRecord } from "@/lib/orders";
import { computeInvoiceData, type InvoiceShopInfo } from "@/lib/invoice";
import { Card } from "@/components/ui/card";
import { PrintButton } from "@/components/print-button";

export const dynamic = "force-dynamic";

export default async function OrderInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <Card className="p-6">Database not connected yet.</Card>
      </div>
    );
  }

  const ctx = await getCurrentUserWithRole();
  if (!ctx.supabase) {
    notFound();
  }
  if (!ctx.user) {
    redirect("/login");
  }

  const { id } = await params;

  let query = ctx.supabase
    .from("orders")
    .select("*, order_items(*)")
    .eq("id", id);

  if (!ctx.isAdmin) {
    query = query.eq("user_id", ctx.user.id);
  }

  const [orderRes, shopRes] = await Promise.all([
    query.maybeSingle(),
    ctx.supabase
      .from("shop_settings")
      .select("shop_name, shop_pincode, gstin, address, phone, email")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  if (orderRes.error || !orderRes.data) {
    notFound();
  }

  const order = orderRes.data as unknown as OrderRecord;
  const shop: InvoiceShopInfo = shopRes.data ?? {
    shop_name: "Ganpati Sales",
    shop_pincode: "493445",
    gstin: null,
    address: null,
    phone: null,
    email: null,
  };

  const invoice = computeInvoiceData(order, shop);
  const backHref = ctx.isAdmin ? `/admin/orders/${order.id}` : `/orders/${order.id}`;

  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={backHref}
          className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to order
        </Link>
        <PrintButton />
      </div>

      <Card className="space-y-6 bg-white p-6 sm:p-8 print:border-0 print:shadow-none">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
              {invoice.invoiceTitle}
            </p>
            <h1 className="mt-1 text-2xl font-bold">{shop.shop_name}</h1>
            <p className="mt-1 whitespace-pre-line text-sm text-[var(--muted-foreground)]">
              {shop.address ? `${shop.address}\n` : ""}
              Pincode: {shop.shop_pincode} (Chhattisgarh)
              {shop.phone ? `\nPhone: ${shop.phone}` : ""}
              {shop.email ? ` · Email: ${shop.email}` : ""}
            </p>
            {shop.gstin && (
              <p className="mt-1 text-sm font-semibold">
                GSTIN: <span className="font-mono">{shop.gstin}</span>
              </p>
            )}
          </div>

          <div className="text-left sm:text-right text-sm">
            <div>
              <span className="text-[var(--muted-foreground)]">Invoice / Order #: </span>
              <strong className="font-mono">{order.order_number}</strong>
            </div>
            <div className="mt-1">
              <span className="text-[var(--muted-foreground)]">Date: </span>
              <span>{new Date(order.created_at).toLocaleDateString("en-IN")}</span>
            </div>
            <div className="mt-1">
              <span className="text-[var(--muted-foreground)]">Payment: </span>
              <span className="font-medium">
                {order.payment_method === "cod" ? "Cash on Delivery" : "PhonePe"} (
                {PAYMENT_STATUS_LABEL[order.payment_status]})
              </span>
            </div>
            {order.phonepe_transaction_id && (
              <div className="mt-1 text-xs text-[var(--muted-foreground)]">
                Txn ID: <code>{order.phonepe_transaction_id}</code>
              </div>
            )}
          </div>
        </div>

        {/* Bill / Ship To */}
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Billed &amp; Shipped To
            </div>
            <div className="mt-1 font-semibold">{order.customer_name}</div>
            <p className="whitespace-pre-line text-[var(--muted-foreground)]">
              {order.shipping_address}
              {"\n"}Pincode: {order.shipping_pincode}, Chhattisgarh
              {"\n"}Phone: {order.customer_phone}
            </p>
          </div>
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              Supply Details
            </div>
            <p className="mt-1 text-[var(--muted-foreground)]">
              Place of supply: Chhattisgarh (Intra-state)
              {order.delivery_rule_label
                ? `\nDelivery rule: ${order.delivery_rule_label}`
                : ""}
              {Number(order.total_weight_kg) > 0
                ? `\nTotal weight: ${order.total_weight_kg} kg`
                : ""}
            </p>
          </div>
        </div>

        {/* Line items table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-y border-[var(--border)] bg-slate-50 text-[var(--muted-foreground)]">
                <th className="py-2 px-2">#</th>
                <th className="py-2 px-2">Item &amp; Code</th>
                <th className="py-2 px-2">HSN</th>
                <th className="py-2 px-2 text-right">Qty</th>
                <th className="py-2 px-2 text-right">Rate</th>
                {invoice.isGstInvoice && (
                  <>
                    <th className="py-2 px-2 text-right">Taxable</th>
                    <th className="py-2 px-2 text-right">CGST</th>
                    <th className="py-2 px-2 text-right">SGST</th>
                  </>
                )}
                <th className="py-2 px-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {invoice.lines.map((line, index) => (
                <tr key={`${line.item_code}-${index}`}>
                  <td className="py-2 px-2 text-[var(--muted-foreground)]">{index + 1}</td>
                  <td className="py-2 px-2">
                    <div className="font-medium">{line.product_name}</div>
                    <div className="text-xs text-[var(--muted-foreground)]">
                      #{line.item_code}
                    </div>
                  </td>
                  <td className="py-2 px-2 font-mono text-xs">
                    {line.hsn_code ?? "—"}
                  </td>
                  <td className="py-2 px-2 text-right">{line.qty}</td>
                  <td className="py-2 px-2 text-right">{formatINR(line.unit_price)}</td>
                  {invoice.isGstInvoice && (
                    <>
                      <td className="py-2 px-2 text-right">
                        {formatINR(line.taxable_value)}
                      </td>
                      <td className="py-2 px-2 text-right">
                        {line.gst_rate > 0
                          ? `${formatINR(line.cgst_amount)} (${line.cgst_rate}%)`
                          : "—"}
                      </td>
                      <td className="py-2 px-2 text-right">
                        {line.gst_rate > 0
                          ? `${formatINR(line.sgst_amount)} (${line.sgst_rate}%)`
                          : "—"}
                      </td>
                    </>
                  )}
                  <td className="py-2 px-2 text-right font-semibold">
                    {formatINR(line.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="flex flex-col items-end border-t border-[var(--border)] pt-4">
          <dl className="w-full max-w-xs space-y-1.5 text-sm">
            {invoice.isGstInvoice && invoice.taxTotal > 0 && (
              <>
                <div className="flex justify-between">
                  <dt className="text-[var(--muted-foreground)]">Taxable value</dt>
                  <dd>{formatINR(invoice.taxableTotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--muted-foreground)]">CGST</dt>
                  <dd>{formatINR(invoice.cgstTotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--muted-foreground)]">SGST</dt>
                  <dd>{formatINR(invoice.sgstTotal)}</dd>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <dt className="text-[var(--muted-foreground)]">Items subtotal</dt>
              <dd>{formatINR(invoice.itemsGrossTotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--muted-foreground)]">Delivery charge</dt>
              <dd>
                {invoice.deliveryCharge === 0
                  ? "Free"
                  : formatINR(invoice.deliveryCharge)}
              </dd>
            </div>
            <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-bold">
              <dt>Grand Total</dt>
              <dd>{formatINR(invoice.grandTotal)}</dd>
            </div>
          </dl>
        </div>

        <p className="border-t border-[var(--border)] pt-4 text-xs text-[var(--muted-foreground)]">
          This is a computer-generated {invoice.invoiceTitle.toLowerCase()} for order{" "}
          {order.order_number}. Rates include applicable GST where an item GST rate is set.
        </p>
      </Card>
    </div>
  );
}
