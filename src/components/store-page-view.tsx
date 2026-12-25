import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { STORE_PAGE_DEFINITIONS, type StorePageSlug } from "@/lib/pages";
import { Card } from "@/components/ui/card";

export async function StorePageView({ slug }: { slug: StorePageSlug }) {
  const def = STORE_PAGE_DEFINITIONS.find((p) => p.slug === slug);
  let title = def?.label ?? slug;
  let body =
    "This page can be updated from Admin → Pages once the database is connected.";

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from("store_pages")
        .select("title, body")
        .eq("slug", slug)
        .maybeSingle();

      if (data) {
        title = data.title;
        body = data.body;
      }
    } catch {
      // Keep fallback message cleanly
    }
  }

  const paragraphs = body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <Link
        href="/"
        className="inline-flex h-10 items-center gap-1.5 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to shop
      </Link>

      <Card className="p-6 sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <div className="mt-4 space-y-4 text-base leading-relaxed text-slate-700">
          {paragraphs.length === 0 ? (
            <p className="text-[var(--muted-foreground)]">
              Details coming soon.
            </p>
          ) : (
            paragraphs.map((para, i) => (
              <p key={i} className="whitespace-pre-line">
                {para}
              </p>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
