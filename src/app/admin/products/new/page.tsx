import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ProductForm } from "@/components/admin/product-form";
import type { Category } from "@/lib/products";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("categories")
    .select("id, name, slug, sort_order")
    .order("name", { ascending: true });

  return (
    <div className="max-w-3xl space-y-4">
      <Link
        href="/admin/products"
        className="inline-flex h-9 items-center gap-1.5 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to products
      </Link>
      <h2 className="text-xl font-bold">Add new product</h2>
      <ProductForm categories={(data ?? []) as Category[]} />
    </div>
  );
}
