import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ProductForm } from "@/components/admin/product-form";
import type { Category } from "@/lib/products";

export const dynamic = "force-dynamic";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const [catRes, prodRes, tiersRes] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, slug, sort_order")
      .order("name", { ascending: true }),
    supabase
      .from("products")
      .select(
        "id, item_code, name, category_id, stock_qty, selling_price, hsn_code, gst_rate, confirm_piece_or_pack, image_path, is_active"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("bulk_price_tiers")
      .select("min_qty, unit_price")
      .eq("product_id", id)
      .order("min_qty", { ascending: true }),
  ]);

  if (!prodRes.data) {
    notFound();
  }

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/admin/products"
          className="inline-flex h-9 items-center gap-1.5 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to products
        </Link>
        {prodRes.data.is_active && (
          <Link
            href={`/products/${encodeURIComponent(prodRes.data.item_code)}`}
            target="_blank"
            className="text-sm font-medium text-[var(--primary)] hover:underline"
          >
            View in shop
          </Link>
        )}
      </div>

      <h2 className="text-xl font-bold">
        Edit product #{prodRes.data.item_code}
      </h2>

      <ProductForm
        categories={(catRes.data ?? []) as Category[]}
        initialProduct={{
          ...prodRes.data,
          bulk_tiers: (tiersRes.data ?? []).map((t) => ({
            min_qty: Number(t.min_qty),
            unit_price: Number(t.unit_price),
          })),
        }}
      />
    </div>
  );
}
