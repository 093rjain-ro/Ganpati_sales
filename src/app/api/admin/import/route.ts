import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { parseProductsCsv } from "@/lib/csv";

const MAX_CSV_BYTES = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let body: { csvText?: unknown; mode?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Could not read the uploaded CSV. Try choosing the file again." },
      { status: 400 }
    );
  }

  const csvText = typeof body.csvText === "string" ? body.csvText : "";
  const mode = body.mode === "commit" ? "commit" : "preview";

  if (!csvText.trim()) {
    return NextResponse.json(
      { error: "The CSV file is empty. Choose a valid products.csv file." },
      { status: 400 }
    );
  }
  if (Buffer.byteLength(csvText, "utf8") > MAX_CSV_BYTES) {
    return NextResponse.json(
      { error: "CSV file is too large (max 5 MB). Split it into smaller files." },
      { status: 413 }
    );
  }

  const preview = parseProductsCsv(csvText);
  if (preview.error) {
    return NextResponse.json({ error: preview.error }, { status: 400 });
  }

  if (mode === "preview") {
    // Also detect which valid codes already exist in DB so staff know they'll be updated
    const codes = preview.validProducts.map((p) => p.item_code);
    const existingCodes = new Set<string>();
    const chunkSize = 500;
    for (let i = 0; i < codes.length; i += chunkSize) {
      const { data } = await auth.supabase
        .from("products")
        .select("item_code")
        .in("item_code", codes.slice(i, i + chunkSize));
      for (const row of data ?? []) existingCodes.add(row.item_code);
    }

    return NextResponse.json({
      ok: true,
      mode: "preview",
      summary: {
        validCount: preview.validProducts.length,
        newCount: preview.validProducts.filter((p) => !existingCodes.has(p.item_code)).length,
        updateCount: preview.validProducts.filter((p) => existingCodes.has(p.item_code)).length,
        categoryCount: preview.categories.length,
        duplicateCount: preview.duplicates.length,
        issueCount: preview.issues.length,
        flaggedPackCount: preview.flaggedPack.length,
      },
      duplicates: preview.duplicates.slice(0, 100),
      issues: preview.issues.slice(0, 100),
      flaggedPack: preview.flaggedPack.slice(0, 100),
      sample: preview.validProducts.slice(0, 20),
    });
  }

  // Commit mode: upsert categories then products in batches of 200
  const categoryMap = new Map<string, string>();
  if (preview.categories.length > 0) {
    const { data: catData, error: catErr } = await auth.supabase
      .from("categories")
      .upsert(preview.categories, { onConflict: "slug" })
      .select("id, name, slug");

    if (catErr) {
      return NextResponse.json(
        { error: "Could not save categories. Run the database migrations and try again." },
        { status: 500 }
      );
    }
    for (const c of catData ?? []) {
      categoryMap.set(c.slug, c.id);
    }
  }

  let importedCount = 0;
  const batchSize = 200;
  for (let i = 0; i < preview.validProducts.length; i += batchSize) {
    const batch = preview.validProducts.slice(i, i + batchSize).map((p) => ({
      item_code: p.item_code,
      name: p.name,
      category_id: p.category_slug ? categoryMap.get(p.category_slug) ?? null : null,
      stock_qty: p.stock_qty,
      selling_price: p.selling_price,
      hsn_code: p.hsn_code,
      confirm_piece_or_pack: p.confirm_piece_or_pack,
      is_active: true,
    }));

    const { error } = await auth.supabase
      .from("products")
      .upsert(batch, { onConflict: "item_code" });

    if (error) {
      return NextResponse.json(
        {
          error: `Import stopped after ${importedCount} items. Check row data and try again.`,
          importedCount,
        },
        { status: 500 }
      );
    }
    importedCount += batch.length;
  }

  return NextResponse.json({
    ok: true,
    mode: "commit",
    importedCount,
    skippedDuplicates: preview.duplicates.length,
    skippedIssues: preview.issues.length,
    flaggedPackCount: preview.flaggedPack.length,
  });
}
