"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Loader2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { STORE_PAGE_DEFINITIONS, type StorePageSlug } from "@/lib/pages";

export type StorePageRow = {
  slug: StorePageSlug;
  title: string;
  body: string;
};

export function PagesEditor({ pages }: { pages: StorePageRow[] }) {
  const [selectedSlug, setSelectedSlug] = useState<StorePageSlug>("contact");
  const bySlug = new Map(pages.map((p) => [p.slug, p]));

  const [drafts, setDrafts] = useState<Record<string, { title: string; body: string }>>(() => {
    const init: Record<string, { title: string; body: string }> = {};
    for (const def of STORE_PAGE_DEFINITIONS) {
      const existing = bySlug.get(def.slug);
      init[def.slug] = {
        title: existing?.title ?? def.label,
        body: existing?.body ?? "",
      };
    }
    return init;
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const currentDef =
    STORE_PAGE_DEFINITIONS.find((d) => d.slug === selectedSlug) ?? STORE_PAGE_DEFINITIONS[0];
  const currentDraft = drafts[selectedSlug] ?? { title: currentDef.label, body: "" };

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/pages/${selectedSlug}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(currentDraft),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not save this page.");
        return;
      }
      setSuccess(`Saved "${currentDraft.title}".`);
    } catch {
      setError("Network error while saving. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {STORE_PAGE_DEFINITIONS.map((def) => (
          <Button
            key={def.slug}
            type="button"
            variant={selectedSlug === def.slug ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setSelectedSlug(def.slug);
              setError(null);
              setSuccess(null);
            }}
          >
            {def.label}
          </Button>
        ))}
      </div>

      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Edit: {currentDef.label}</h2>
            <Link
              href={currentDef.href}
              target="_blank"
              className="inline-flex items-center gap-1 text-sm font-medium text-[var(--primary)] hover:underline"
            >
              View live page
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {error}
            </div>
          )}
          {success && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              {success}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="page_title" className="text-sm font-medium">
              Page title
            </label>
            <Input
              id="page_title"
              required
              value={currentDraft.title}
              onChange={(e) =>
                setDrafts((prev) => ({
                  ...prev,
                  [selectedSlug]: { ...currentDraft, title: e.target.value },
                }))
              }
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="page_body" className="text-sm font-medium">
              Page text
            </label>
            <Textarea
              id="page_body"
              rows={10}
              value={currentDraft.body}
              onChange={(e) =>
                setDrafts((prev) => ({
                  ...prev,
                  [selectedSlug]: { ...currentDraft, body: e.target.value },
                }))
              }
            />
            <p className="text-xs text-[var(--muted-foreground)]">
              Write in plain text. Leave a blank line between paragraphs.
            </p>
          </div>

          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
            {saving ? "Saving..." : "Save page"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
