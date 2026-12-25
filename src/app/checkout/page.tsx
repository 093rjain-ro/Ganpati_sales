import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { isPhonePeConfigured } from "@/lib/phonepe";
import { Card } from "@/components/ui/card";
import { CheckoutClient } from "@/components/checkout-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Checkout · Ganpati Sales",
};

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ pincode?: string }>;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <Card className="p-6">
          <h1 className="text-xl font-bold">Checkout not connected yet</h1>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            Add your Supabase keys in <code>.env.local</code> and restart the app.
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
    .select("full_name, phone, email")
    .eq("id", data.user.id)
    .maybeSingle();

  const sp = await searchParams;
  const initialPincode = /^\d{6}$/.test((sp.pincode ?? "").trim())
    ? (sp.pincode ?? "").trim()
    : "";

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Checkout</h1>
        <Link
          href="/cart"
          className="text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
        >
          ← Back to cart
        </Link>
      </div>

      <CheckoutClient
        userEmail={profile?.email ?? data.user.email ?? ""}
        initialName={profile?.full_name ?? ""}
        initialPhone={profile?.phone ?? ""}
        initialPincode={initialPincode}
        phonePeEnabled={isPhonePeConfigured()}
      />
    </div>
  );
}
