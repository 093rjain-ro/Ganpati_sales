import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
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
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <footer className="mt-10 border-t border-[var(--border)] bg-white py-6 text-center text-sm text-[var(--muted-foreground)]">
          <div className="mx-auto max-w-6xl px-4">
            <p className="font-medium text-[var(--foreground)]">Ganpati Sales</p>
            <p className="mt-1">
              Hardware &amp; Electrical · Pincode 493445 · Chhattisgarh delivery
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
