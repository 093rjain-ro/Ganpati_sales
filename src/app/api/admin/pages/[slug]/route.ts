import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { isValidStorePageSlug } from "@/lib/pages";

export async function PUT(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { slug } = await context.params;
  if (!isValidStorePageSlug(slug)) {
    return NextResponse.json({ error: "Unknown page." }, { status: 404 });
  }

  let body: { title?: unknown; body?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Could not read page text. Please try saving again." },
      { status: 400 }
    );
  }

  const title = String(body.title ?? "").trim();
  const pageBody = String(body.body ?? "").trim();

  if (!title) {
    return NextResponse.json(
      { error: "Enter a page title before saving." },
      { status: 400 }
    );
  }
  if (pageBody.length > 20000) {
    return NextResponse.json(
      { error: "Page text is too long (max 20,000 characters)." },
      { status: 400 }
    );
  }

  const { error } = await auth.supabase
    .from("store_pages")
    .upsert({ slug, title, body: pageBody }, { onConflict: "slug" });

  if (error) {
    return NextResponse.json(
      { error: "Could not save this page. Check that 0002_phase2.sql has been run." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
