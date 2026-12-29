import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { QuotesClient, type CustomerQuoteRow } from "@/components/quotes-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Bulk & Delivery Quotes · Ganpati Sales",
};

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; item?: string }>;
}) {
  const sp = await searchParams;
  const initialType = sp.type === "delivery" ? "delivery" : "bulk";
  const initialItemText = sp.item ? `Item #${sp.item} — ` : "";

  let userEmail = "";
  let isSignedIn = false;
  let initialQuotes: CustomerQuoteRow[] = [];

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (userData.user) {
      isSignedIn = true;
      userEmail = userData.user.email ?? "";
      const { data } = await supabase
        .from("delivery_quote_requests")
        .select(
          "id, quote_type, pincode, items_summary, requested_items_text, subtotal_estimate, notes, status, quoted_charge, quoted_total, admin_note, created_at"
        )
        .eq("user_id", userData.user.id)
        .order("created_at", { ascending: false })
        .limit(50);
      initialQuotes = (data ?? []) as CustomerQuoteRow[];
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Bulk &amp; delivery quotes
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Need large contractor quantities or custom Chhattisgarh transport pricing?
          Send your list and we will confirm rates before you place the order.
        </p>
      </div>

      <QuotesClient
        initialType={initialType}
        initialItemText={initialItemText}
        initialQuotes={initialQuotes}
        userEmail={userEmail}
        isSignedIn={isSignedIn}
      />
    </div>
  );
}
