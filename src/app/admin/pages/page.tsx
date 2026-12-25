import { createClient } from "@/lib/supabase/server";
import { PagesEditor, type StorePageRow } from "@/components/admin/pages-editor";

export const dynamic = "force-dynamic";

export default async function AdminPagesPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("store_pages")
    .select("slug, title, body");

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h2 className="text-xl font-bold">Edit store info pages</h2>
        <p className="text-sm text-[var(--muted-foreground)]">
          Update Contact, Privacy, Terms, Shipping, and Returns/Refunds in plain
          English.
        </p>
      </div>
      <PagesEditor pages={(data ?? []) as StorePageRow[]} />
    </div>
  );
}
