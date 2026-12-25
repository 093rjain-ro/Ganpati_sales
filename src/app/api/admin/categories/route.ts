import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { slugifyCategory } from "@/lib/products";

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Could not read category name. Try again." },
      { status: 400 }
    );
  }

  const name = String(body.name ?? "").trim();
  const slug = slugifyCategory(name);
  if (!name || !slug) {
    return NextResponse.json(
      { error: "Enter a category name using letters or numbers." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("categories")
    .upsert({ name, slug }, { onConflict: "slug" })
    .select("id, name, slug, sort_order")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Could not save this category. Please try again." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, category: data }, { status: 201 });
}
