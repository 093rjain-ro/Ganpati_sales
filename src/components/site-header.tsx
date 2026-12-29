import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { MapPin, User } from "lucide-react";
import { CartButton } from "@/components/cart-button";

export async function SiteHeader() {
  let userEmail: string | null = null;
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      userEmail = data.user?.email ?? null;
    } catch {
      userEmail = null;
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link href="/" className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold tracking-tight text-[var(--foreground)]">
            Ganpati Sales
          </div>
          <div className="flex items-center gap-1 text-xs text-[var(--muted-foreground)]">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">493445 · Chhattisgarh delivery</span>
          </div>
        </Link>

        <nav className="flex items-center gap-2">
          <Link
            href="/quotes"
            className="hidden sm:inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Bulk Quote
          </Link>
          <Link
            href="/track"
            className="hidden sm:inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Track Order
          </Link>
          <CartButton />
          <Link
            href={userEmail ? "/account" : "/login"}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-3.5 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--muted)]"
          >
            <User className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{userEmail ? "Account" : "Sign in"}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
