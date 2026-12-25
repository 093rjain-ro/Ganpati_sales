import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatINR, type Product } from "@/lib/products";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ToggleActiveButton } from "@/components/admin/toggle-active-button";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 30;

function sanitizeSearch(raw: string): string {
  return raw.replace(/[,()%]/g, " ").trim().slice(0, 80);
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; page?: string }>;
}) {
  const params = await searchParams;
  const queryText = sanitizeSearch(params.q ?? "");
  const filter = (params.filter ?? "all").toLowerCase();
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("products")
    .select(
      "id, item_code, name, stock_qty, selling_price, confirm_piece_or_pack, image_path, is_active, categories(id, name, slug)",
      { count: "exact" }
    );

  if (filter === "hidden") query = query.eq("is_active", false);
  if (filter === "out") query = query.eq("stock_qty", 0);
  if (filter === "pack") query = query.eq("confirm_piece_or_pack", true);
  if (filter === "nophoto") query = query.is("image_path", null);

  if (queryText) {
    query = query.or(`name.ilike.%${queryText}%,item_code.ilike.%${queryText}%`);
  }

  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await query
    .order("item_code", { ascending: true })
    .range(from, from + PAGE_SIZE - 1);

  const products = (data ?? []) as unknown as Product[];
  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const filters = [
    { key: "all", label: "All" },
    { key: "hidden", label: "Hidden" },
    { key: "out", label: "Out of stock" },
    { key: "pack", label: "Piece/pack check" },
    { key: "nophoto", label: "No photo" },
  ];

  function buildHref(nextFilter: string, nextPage = 1) {
    const sp = new URLSearchParams();
    if (queryText) sp.set("q", queryText);
    if (nextFilter !== "all") sp.set("filter", nextFilter);
    if (nextPage > 1) sp.set("page", String(nextPage));
    const qs = sp.toString();
    return qs ? `/admin/products?${qs}` : "/admin/products";
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Products ({totalCount})</h2>
        <Link
          href="/admin/products/new"
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add product
        </Link>
      </div>

      <form action="/admin/products" method="get" className="flex gap-2">
        {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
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
          />
        </div>
        <Button type="submit">Search</Button>
      </form>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {filters.map((f) => (
          <Link
            key={f.key}
            href={buildHref(f.key)}
            className={`inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm font-medium ${
              filter === f.key
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] bg-white hover:bg-[var(--muted)]"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {error ? (
        <Card className="p-6 text-sm text-red-800 bg-red-50 border-red-200">
          Could not load products. Check that the database migrations have been run and refresh the page.
        </Card>
      ) : products.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[var(--muted-foreground)]">
          No products match this filter. Try another search or add a product.
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--muted)]">
              <tr>
                <th className="px-3 py-2.5 font-medium">#</th>
                <th className="px-3 py-2.5 font-medium">Item name</th>
                <th className="px-3 py-2.5 font-medium">Price</th>
                <th className="px-3 py-2.5 font-medium">Stock</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {products.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-3 font-medium">{p.item_code}</td>
                  <td className="px-3 py-3">
                    <div className="font-medium">{p.name}</div>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      {p.categories?.name && (
                        <span className="text-xs text-[var(--muted-foreground)]">
                          {p.categories.name}
                        </span>
                      )}
                      {p.confirm_piece_or_pack && (
                        <Badge variant="warning">Piece/pack</Badge>
                      )}
                      {!p.image_path && <Badge variant="outline">No photo</Badge>}
                    </div>
                  </td>
                  <td className="px-3 py-3 font-medium">
                    {formatINR(p.selling_price)}
                  </td>
                  <td className="px-3 py-3">{p.stock_qty}</td>
                  <td className="px-3 py-3">
                    <Badge variant={p.is_active ? "success" : "danger"}>
                      {p.is_active ? "Visible" : "Hidden"}
                    </Badge>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-2">
                      <ToggleActiveButton productId={p.id} isActive={p.is_active} />
                      <Link
                        href={`/admin/products/${p.id}`}
                        className="inline-flex h-10 items-center rounded-lg border border-[var(--border)] bg-white px-3.5 text-sm font-medium hover:bg-[var(--muted)]"
                      >
                        Edit
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          {page > 1 && (
            <Link
              href={buildHref(filter, page - 1)}
              className="inline-flex h-10 items-center rounded-lg border border-[var(--border)] bg-white px-4 text-sm font-medium hover:bg-[var(--muted)]"
            >
              Previous
            </Link>
          )}
          <span className="text-sm text-[var(--muted-foreground)]">
            {page} / {totalPages}
          </span>
          {page < totalPages && (
            <Link
              href={buildHref(filter, page + 1)}
              className="inline-flex h-10 items-center rounded-lg border border-[var(--border)] bg-white px-4 text-sm font-medium hover:bg-[var(--muted)]"
            >
              Next
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
