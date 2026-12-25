import Link from "next/link";
import { Search, AlertCircle, PackageOpen } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import {
  formatINR,
  isSupabaseConfigured,
  type Category,
  type Product,
} from "@/lib/products";
import { ProductImage } from "@/components/product-image";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

function sanitizeSearch(raw: string): string {
  return raw.replace(/[,()%]/g, " ").trim().slice(0, 80);
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>;
}) {
  const params = await searchParams;
  const queryText = sanitizeSearch(params.q ?? "");
  const categorySlug = (params.category ?? "").trim().toLowerCase();
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card className="p-6">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-6 w-6 shrink-0 text-[var(--primary)]"
              aria-hidden="true"
            />
            <div>
              <h1 className="text-xl font-bold">Store setup in progress</h1>
              <p className="mt-2 text-sm text-[var(--muted-foreground)]">
                Connect your Supabase database to load products and sign-in:
              </p>
              <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-[var(--foreground)]">
                <li>
                  Copy <code>.env.example</code> to <code>.env.local</code> and
                  fill in your Supabase URL and keys.
                </li>
                <li>
                  Run <code>supabase/migrations/0001_phase1.sql</code> in the
                  Supabase SQL Editor.
                </li>
                <li>
                  Put <code>products.csv</code> in this folder and run{" "}
                  <code>npm run import:products</code>.
                </li>
              </ol>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  let categories: Category[] = [];
  let products: Product[] = [];
  let totalCount = 0;
  let loadError: string | null = null;

  try {
    const supabase = await createClient();

    const { data: catData, error: catError } = await supabase
      .from("categories")
      .select("id, name, slug, sort_order")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (catError) throw catError;
    categories = catData ?? [];

    const selectedCat = categories.find((c) => c.slug === categorySlug);

    let productQuery = supabase
      .from("products")
      .select(
        "id, item_code, name, category_id, stock_qty, selling_price, hsn_code, gst_rate, confirm_piece_or_pack, image_path, is_active, categories(id, name, slug)",
        { count: "exact" }
      )
      .eq("is_active", true);

    if (selectedCat) {
      productQuery = productQuery.eq("category_id", selectedCat.id);
    } else if (categorySlug) {
      // Unknown category slug -> return empty cleanly
      productQuery = productQuery.eq(
        "category_id",
        "00000000-0000-0000-0000-000000000000"
      );
    }

    if (queryText) {
      productQuery = productQuery.or(
        `name.ilike.%${queryText}%,item_code.ilike.%${queryText}%`
      );
    }

    const from = (page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const { data: prodData, count, error: prodError } = await productQuery
      .order("item_code", { ascending: true })
      .range(from, to);

    if (prodError) throw prodError;
    products = (prodData ?? []) as unknown as Product[];
    totalCount = count ?? 0;
  } catch {
    loadError =
      "We could not load products right now. Please refresh the page or check that the database migration has been run.";
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  function buildPageHref(nextPage: number) {
    const sp = new URLSearchParams();
    if (queryText) sp.set("q", queryText);
    if (categorySlug) sp.set("category", categorySlug);
    if (nextPage > 1) sp.set("page", String(nextPage));
    const qs = sp.toString();
    return qs ? `/?${qs}` : "/";
  }

  function buildCategoryHref(slug: string) {
    const sp = new URLSearchParams();
    if (queryText) sp.set("q", queryText);
    if (slug) sp.set("category", slug);
    const qs = sp.toString();
    return qs ? `/?${qs}` : "/";
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5">
      <form action="/" method="get" className="flex gap-2">
        {categorySlug && (
          <input type="hidden" name="category" value={categorySlug} />
        )}
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            name="q"
            defaultValue={queryText}
            placeholder="Search by item name or # code..."
            className="pl-11"
            aria-label="Search products"
          />
        </div>
        <Button type="submit">Search</Button>
      </form>

      {categories.length > 0 && (
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          role="navigation"
          aria-label="Categories"
        >
          <Link
            href={buildCategoryHref("")}
            className={`inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-medium ${
              !categorySlug
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)]"
            }`}
          >
            All items
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={buildCategoryHref(cat.slug)}
              className={`inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-medium ${
                categorySlug === cat.slug
                  ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                  : "border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              {cat.name}
            </Link>
          ))}
        </div>
      )}

      {loadError ? (
        <Card className="p-6 text-center">
          <AlertCircle
            className="mx-auto h-8 w-8 text-[var(--destructive)]"
            aria-hidden="true"
          />
          <p className="mt-2 font-medium">{loadError}</p>
          <div className="mt-4">
            <Link
              href="/"
              className="inline-flex h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
            >
              Try again
            </Link>
          </div>
        </Card>
      ) : products.length === 0 ? (
        <Card className="p-8 text-center">
          <PackageOpen
            className="mx-auto h-10 w-10 text-slate-400"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-lg font-semibold">No products found</h2>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            {queryText || categorySlug
              ? "Try a different search word or clear your filters."
              : "Import products.csv to show your catalogue here."}
          </p>
          {(queryText || categorySlug) && (
            <div className="mt-4">
              <Link
                href="/"
                className="inline-flex h-11 items-center rounded-lg border border-[var(--border)] bg-white px-5 text-sm font-medium hover:bg-[var(--muted)]"
              >
                Show all items
              </Link>
            </div>
          )}
        </Card>
      ) : (
        <>
          <div className="flex items-center justify-between text-sm text-[var(--muted-foreground)]">
            <span>
              {totalCount} {totalCount === 1 ? "item" : "items"}
              {queryText ? ` for "${queryText}"` : ""}
            </span>
            {totalPages > 1 && (
              <span>
                Page {page} of {totalPages}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
              <Link
                key={product.id}
                href={`/products/${encodeURIComponent(product.item_code)}`}
                className="group block"
              >
                <Card className="flex h-full flex-col overflow-hidden transition-colors group-hover:border-[var(--primary)]">
                  <div className="aspect-square w-full overflow-hidden border-b border-[var(--border)] bg-[var(--muted)]">
                    <ProductImage
                      imagePath={product.image_path}
                      alt={product.name}
                      itemCode={product.item_code}
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5 p-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
                      <span>#{product.item_code}</span>
                      {product.categories?.name && (
                        <span className="truncate">
                          {product.categories.name}
                        </span>
                      )}
                    </div>
                    <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--foreground)]">
                      {product.name}
                    </h2>
                    <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-[var(--foreground)]">
                        {formatINR(product.selling_price)}
                      </span>
                      <Badge
                        variant={product.stock_qty > 0 ? "success" : "danger"}
                      >
                        {product.stock_qty > 0 ? "In stock" : "Out"}
                      </Badge>
                    </div>
                    {product.confirm_piece_or_pack && (
                      <Badge variant="warning" className="w-fit mt-1">
                        Confirm piece or pack
                      </Badge>
                    )}
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              {page > 1 && (
                <Link
                  href={buildPageHref(page - 1)}
                  className="inline-flex h-11 items-center rounded-lg border border-[var(--border)] bg-white px-5 text-sm font-medium hover:bg-[var(--muted)]"
                >
                  Previous
                </Link>
              )}
              <span className="text-sm text-[var(--muted-foreground)]">
                {page} / {totalPages}
              </span>
              {page < totalPages && (
                <Link
                  href={buildPageHref(page + 1)}
                  className="inline-flex h-11 items-center rounded-lg border border-[var(--border)] bg-white px-5 text-sm font-medium hover:bg-[var(--muted)]"
                >
                  Next
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
