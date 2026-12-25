import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "@/components/admin/settings-form";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("shop_settings")
    .select("shop_name, shop_pincode, gstin, address, phone, email")
    .eq("id", 1)
    .maybeSingle();

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h2 className="text-xl font-bold">Shop details &amp; GSTIN</h2>
        <p className="text-sm text-[var(--muted-foreground)]">
          Used on your invoices and contact details. GSTIN is optional.
        </p>
      </div>
      <SettingsForm
        initial={
          data ?? {
            shop_name: "Ganpati Sales",
            shop_pincode: "493445",
            gstin: null,
            address: null,
            phone: null,
            email: null,
          }
        }
      />
    </div>
  );
}
