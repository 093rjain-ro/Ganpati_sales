import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, AlertCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatINR, isSupabaseConfigured, type Product } from "@/lib/products";
import { ProductImage } from "@/components/product-image";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const itemCode = decodeURIComponent(code);

  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <Card className="p-6">
          <div className="flex items-center gap-2 text-[var(--primary)]">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
            <h1 className="text-lg font-semibold">Database not connected</h1>
          </div>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            Add your Supabase keys in <code>.env.local</code> to view product
            details.
          </p>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select(
      "id, item_code, name, category_id, stock_qty, selling_price, hsn_code, gst_rate, confirm_piece_or_pack, image_path, is_active, categories(id, name, slug)"
    )
    .eq("item_code", itemCode)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !data) {
    notFound();
  }

  const product = data as unknown as Product;

  const { data: tierRows } = await supabase
    .from("bulk_price_tiers")
    .select("min_qty, unit_price")
    .eq("product_id", product.id)
    .order("min_qty", { ascending: true });
  const tiers = tierRows ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-5">
      <Link
        href="/"
        className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to products
      </Link>

      <Card className="overflow-hidden">
        <div className="grid gap-0 md:grid-cols-2">
          <div className="aspect-square w-full border-b border-[var(--border)] bg-[var(--muted)] md:border-b-0 md:border-r">
            <ProductImage
              imagePath={product.image_path}
              alt={product.name}
              itemCode={product.item_code}
              priority
            />
          </div>

          <div className="flex flex-col gap-4 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">Item #{product.item_code}</Badge>
              {product.categories?.name && (
                <Link href={`/?category=${encodeURIComponent(product.categories.slug)}`}>
                  <Badge>{product.categories.name}</Badge>
                </Link>
              )}
            </div>

            <h1 className="text-2xl font-bold leading-tight text-[var(--foreground)]">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-3xl font-bold text-[var(--foreground)]">
                {formatINR(product.selling_price)}
              </span>
              <Badge variant={product.stock_qty > 0 ? "success" : "danger"}>
                {product.stock_qty > 0
                  ? `In stock (${product.stock_qty})`
                  : "Out of stock"}
              </Badge>
            </div>

            {product.confirm_piece_or_pack && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <strong>Confirm piece or pack:</strong> Please check whether
                this price is for a single piece or a full pack before ordering.
              </div>
            )}

            <dl className="grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-4 text-sm">
              <div>
                <dt className="text-[var(--muted-foreground)]">Item code</dt>
                <dd className="font-medium">#{product.item_code}</dd>
              </div>
              <div>
                <dt className="text-[var(--muted-foreground)]">Delivery</dt>
                <dd className="font-medium">Chhattisgarh (from 493445)</dd>
              </div>
              {product.hsn_code && (
                <div>
                  <dt className="text-[var(--muted-foreground)]">HSN/SAC</dt>
                  <dd className="font-medium">{product.hsn_code}</dd>
                </div>
              )}
              {product.gst_rate !== null && product.gst_rate !== undefined && (
                <div>
                  <dt className="text-[var(--muted-foreground)]">GST rate</dt>
                  <dd className="font-medium">{product.gst_rate}%</dd>
                </div>
              )}
            </dl>

            {tiers.length > 0 && (
              <div className="rounded-lg border border-[var(--border)] p-3 text-sm">
                <div className="font-semibold mb-1.5">Bulk pricing</div>
                <div className="flex flex-wrap gap-3">
                  {tiers.map((t) => (
                    <span
                      key={t.min_qty}
                      className="rounded-md bg-[var(--muted)] px-2.5 py-1"
                    >
                      {t.min_qty}+ units: <strong>{formatINR(t.unit_price)}</strong> each
                    </span>
                  ))}
                </div>
              </div>
            )}

            <AddToCartButton
              itemCode={product.item_code}
              name={product.name}
              basePrice={Number(product.selling_price)}
              stockQty={Number(product.stock_qty)}
              imagePath={product.image_path}
              confirmPieceOrPack={Boolean(product.confirm_piece_or_pack)}
              tiers={tiers.map((t) => ({
                min_qty: Number(t.min_qty),
                unit_price: Number(t.unit_price),
              }))}
            />

            <Link
              href={`/quotes?type=bulk&item=${encodeURIComponent(product.item_code)}`}
              className="text-sm font-medium text-[var(--primary)] hover:underline"
            >
              Need a larger contractor / bulk quantity? Request a bulk quote →
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
