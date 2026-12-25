import { createClient } from "@/lib/supabase/server";
import type { DeliveryPincode, DeliveryRule } from "@/lib/delivery";
import { DeliveryManager } from "@/components/admin/delivery-manager";

export const dynamic = "force-dynamic";

export default async function AdminDeliveryPage() {
  const supabase = await createClient();

  const [pinRes, rulesRes, quotesRes] = await Promise.all([
    supabase
      .from("delivery_pincodes")
      .select("pincode, area_name, zone, is_serviceable, cod_allowed, updated_at")
      .order("pincode", { ascending: true }),
    supabase
      .from("delivery_rules")
      .select("*")
      .order("priority", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("delivery_quote_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return (
    <DeliveryManager
      initialPincodes={(pinRes.data ?? []) as DeliveryPincode[]}
      initialRules={(rulesRes.data ?? []) as DeliveryRule[]}
      initialQuotes={quotesRes.data ?? []}
    />
  );
}
