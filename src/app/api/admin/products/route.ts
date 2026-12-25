import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { needsPieceOrPackConfirm } from "@/lib/products";
import { parseBulkTiers } from "@/lib/validation";

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Could not read form data. Refresh the page and try again." },
      { status: 400 }
    );
  }

  const itemCode = String(body.item_code ?? "").trim();
  const name = String(body.name ?? "").trim();
  const categoryId = body.category_id ? String(body.category_id).trim() : null;
  const stockQty = Number(body.stock_qty ?? 0);
  const sellingPrice = Number(body.selling_price);
  const hsnCode = body.hsn_code ? String(body.hsn_code).trim() || null : null;
  const gstRaw =
    body.gst_rate === "" || body.gst_rate === null || body.gst_rate === undefined
      ? null
      : Number(body.gst_rate);
  const isActive = body.is_active !== false;
  const confirmPack =
    typeof body.confirm_piece_or_pack === "boolean"
      ? body.confirm_piece_or_pack
      : needsPieceOrPackConfirm(name);

  if (!itemCode) {
    return NextResponse.json(
      { error: "Enter the item code (#) before saving." },
      { status: 400 }
    );
  }
  if (!name) {
    return NextResponse.json(
      { error: "Enter the item name before saving." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(stockQty) || stockQty < 0) {
    return NextResponse.json(
      { error: "Stock quantity must be a whole number (0 or higher)." },
      { status: 400 }
    );
  }
  if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
    return NextResponse.json(
      { error: "Enter a valid selling price (0 or higher)." },
      { status: 400 }
    );
  }
  if (gstRaw !== null && (!Number.isFinite(gstRaw) || gstRaw < 0 || gstRaw > 100)) {
    return NextResponse.json(
      { error: "GST rate must be blank or a number between 0 and 100." },
      { status: 400 }
    );
  }

  const tierResult = parseBulkTiers(body.bulk_tiers);
  if (tierResult.error) {
    return NextResponse.json({ error: tierResult.error }, { status: 400 });
  }

  const { data: created, error } = await auth.supabase
    .from("products")
    .insert({
      item_code: itemCode,
      name,
      category_id: categoryId || null,
      stock_qty: stockQty,
      selling_price: sellingPrice,
      hsn_code: hsnCode,
      gst_rate: gstRaw,
      confirm_piece_or_pack: confirmPack,
      is_active: isActive,
    })
    .select("id, item_code")
    .single();

  if (error) {
    const msg =
      error.code === "23505"
        ? `Item code #${itemCode} already exists. Use a different code or edit the existing product.`
        : "Could not save this product. Check the fields and try again.";
    return NextResponse.json({ error: msg }, { status: error.code === "23505" ? 409 : 400 });
  }

  if (tierResult.tiers.length > 0) {
    const { error: tierErr } = await auth.supabase.from("bulk_price_tiers").insert(
      tierResult.tiers.map((t) => ({
        product_id: created.id,
        min_qty: t.min_qty,
        unit_price: t.unit_price,
      }))
    );
    if (tierErr) {
      return NextResponse.json(
        {
          error:
            "Product was created, but bulk price tiers could not be saved. Open the product and save tiers again.",
          id: created.id,
        },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ ok: true, id: created.id, item_code: created.item_code }, { status: 201 });
}
