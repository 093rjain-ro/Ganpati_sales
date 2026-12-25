import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { getCurrentUserWithRole } from "@/lib/auth";
import { Card } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const ADMIN_LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/delivery", label: "Delivery" },
  { href: "/admin/products", label: "Products" },
  { href: "/admin/import", label: "CSV Import" },
  { href: "/admin/photos", label: "Bulk Photos" },
  { href: "/admin/settings", label: "Shop Info" },
  { href: "/admin/pages", label: "Pages" },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getCurrentUserWithRole();

  if (!ctx.configured) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <Card className="p-6">
          <h1 className="text-xl font-bold">Admin not connected yet</h1>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            Add your Supabase keys in <code>.env.local</code>, run the database
            migrations, and restart the app.
          </p>
        </Card>
      </div>
    );
  }

  if (!ctx.user) {
    redirect("/login");
  }

  if (!ctx.isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <Card className="p-6 text-center">
          <ShieldAlert
            className="mx-auto h-9 w-9 text-[var(--destructive)]"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-xl font-bold">Admin access required</h1>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            You are signed in as <strong>{ctx.user.email}</strong>, which is a
            customer account. Ask the shop owner to grant admin access if you
            work at Ganpati Sales.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex h-11 items-center rounded-lg bg-[var(--primary)] px-5 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
          >
            Back to shop
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin panel</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Signed in as {ctx.user.email}
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex h-10 items-center rounded-lg border border-[var(--border)] bg-white px-4 text-sm font-medium hover:bg-[var(--muted)]"
        >
          View shop
        </Link>
      </div>

      <nav
        aria-label="Admin menu"
        className="flex gap-2 overflow-x-auto pb-1"
      >
        {ADMIN_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="inline-flex h-10 shrink-0 items-center rounded-lg border border-[var(--border)] bg-white px-4 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--muted)]"
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {children}
    </div>
  );
}
