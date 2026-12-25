import Link from "next/link";
import { Plus, FileSpreadsheet, Images, Settings, FileText, ShoppingBag, Truck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const supabase = await createClient();

  const [
    totalRes,
    hiddenRes,
    outRes,
    packRes,
    noPhotoRes,
    openOrdersRes,
    returnsRes,
    quotesRes,
  ] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("is_active", false),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("stock_qty", 0),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("confirm_piece_or_pack", true),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .is("image_path", null),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("order_status", ["placed", "confirmed", "packed"]),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("return_status", "requested"),
    supabase
      .from("delivery_quote_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "open"),
  ]);

  const stats = [
    { label: "Active orders", value: openOrdersRes.count ?? 0, href: "/admin/orders?filter=active" },
    { label: "Return requests", value: returnsRes.count ?? 0, href: "/admin/orders?filter=returns" },
    { label: "Delivery quotes", value: quotesRes.count ?? 0, href: "/admin/delivery" },
    { label: "Total products", value: totalRes.count ?? 0, href: "/admin/products" },
    { label: "Hidden items", value: hiddenRes.count ?? 0, href: "/admin/products?filter=hidden" },
    { label: "Out of stock", value: outRes.count ?? 0, href: "/admin/products?filter=out" },
    { label: "Need piece/pack check", value: packRes.count ?? 0, href: "/admin/products?filter=pack" },
    { label: "Missing photo", value: noPhotoRes.count ?? 0, href: "/admin/products?filter=nophoto" },
  ];

  const actions = [
    { href: "/admin/orders", label: "Manage orders", icon: ShoppingBag },
    { href: "/admin/delivery", label: "Pincodes & delivery", icon: Truck },
    { href: "/admin/products/new", label: "Add product", icon: Plus },
    { href: "/admin/import", label: "Import CSV", icon: FileSpreadsheet },
    { href: "/admin/photos", label: "Upload photos", icon: Images },
    { href: "/admin/settings", label: "Shop & GSTIN", icon: Settings },
    { href: "/admin/pages", label: "Edit info pages", icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="p-4 hover:border-[var(--primary)] transition-colors">
              <div className="text-xs text-[var(--muted-foreground)]">{s.label}</div>
              <div className="mt-1 text-3xl font-bold">{s.value}</div>
            </Card>
          </Link>
        ))}
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Quick actions</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {actions.map((a) => {
            const Icon = a.icon;
            return (
              <Link key={a.href} href={a.href}>
                <Card className="flex items-center gap-3 p-4 hover:border-[var(--primary)] transition-colors">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--muted)] text-[var(--primary)]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="text-base font-medium">{a.label}</span>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
