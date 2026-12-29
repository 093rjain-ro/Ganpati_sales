import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { CartProvider } from "@/components/cart-provider";
import { STORE_PAGE_DEFINITIONS } from "@/lib/pages";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ganpati Sales · Hardware & Electrical",
  description:
    "Single units and bulk hardware & electrical supplies. Delivering across Chhattisgarh from pincode 493445.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-[var(--foreground)]">
        <CartProvider>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <footer className="mt-10 border-t border-[var(--border)] bg-white py-6 text-center text-sm text-[var(--muted-foreground)] print:hidden">
            <div className="mx-auto max-w-6xl space-y-3 px-4">
              <div className="flex flex-wrap justify-center gap-x-5 gap-y-2">
                <Link href="/quotes" className="hover:text-[var(--foreground)] hover:underline">
                  Bulk Quotes
                </Link>
                <Link href="/track" className="hover:text-[var(--foreground)] hover:underline">
                  Track Order
                </Link>
                {STORE_PAGE_DEFINITIONS.map((p) => (
                  <Link
                    key={p.slug}
                    href={p.href}
                    className="hover:text-[var(--foreground)] hover:underline"
                  >
                    {p.label}
                  </Link>
                ))}
              </div>
              <div>
                <p className="font-medium text-[var(--foreground)]">Ganpati Sales</p>
                <p className="mt-0.5">
                  Hardware &amp; Electrical · Pincode 493445 · Chhattisgarh delivery
                </p>
              </div>
            </div>
          </footer>
        </CartProvider>
      </body>
    </html>
  );
}
