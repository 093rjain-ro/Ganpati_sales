import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Account · Ganpati Sales",
};

export default async function AccountPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <Card className="p-6">
          <h1 className="text-xl font-bold">Account not connected yet</h1>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            Add your Supabase URL and keys in <code>.env.local</code>, then
            restart the app to enable sign-in.
          </p>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, full_name, role")
    .eq("id", data.user.id)
    .maybeSingle();

  const role = profile?.role === "admin" ? "admin" : "customer";

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">My account</h1>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              {profile?.email ?? data.user.email}
            </p>
          </div>
          <Badge variant={role === "admin" ? "warning" : "default"}>
            {role === "admin" ? "Admin" : "Customer"}
          </Badge>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {role === "admin" && (
            <Link
              href="/admin"
              className="inline-flex h-12 items-center justify-center rounded-lg bg-[var(--primary)] px-5 text-base font-medium text-white hover:bg-[var(--primary-hover)]"
            >
              Open Admin Panel
            </Link>
          )}
          <Link
            href="/orders"
            className="inline-flex h-12 items-center justify-center rounded-lg border border-[var(--border)] bg-white px-5 text-base font-medium hover:bg-[var(--muted)]"
          >
            My orders
          </Link>
          <Link
            href="/quotes"
            className="inline-flex h-12 items-center justify-center rounded-lg border border-[var(--border)] bg-white px-5 text-base font-medium hover:bg-[var(--muted)]"
          >
            My quotes
          </Link>
          <Link
            href="/"
            className="inline-flex h-12 items-center justify-center rounded-lg border border-[var(--border)] bg-white px-5 text-base font-medium hover:bg-[var(--muted)]"
          >
            Browse products
          </Link>
          <form action="/api/auth/logout" method="post">
            <Button type="submit" variant="outline">
              Sign out
            </Button>
          </form>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Orders</h2>
            <p className="mt-1 text-sm text-[var(--muted-foreground)]">
              View order status, cancel upcoming orders, or request a return after
              delivery.
            </p>
          </div>
          <Link
            href="/orders"
            className="inline-flex h-10 items-center rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white hover:bg-[var(--primary-hover)]"
          >
            View my orders
          </Link>
        </div>
      </Card>
    </div>
  );
}
