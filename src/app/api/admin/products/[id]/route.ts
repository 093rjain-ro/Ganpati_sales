import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { parseBulkTiers } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Missing product ID." }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Could not read form data. Refresh the page and try again." },
      { status: 400 }
    );
  }

  const updates: Record<string, unknown> = {};

  if ("item_code" in body) {
    const itemCode = String(body.item_code ?? "").trim();
    if (!itemCode) {
      return NextResponse.json(
        { error: "Item code (#) cannot be blank." },
        { status: 400 }
      );
    }
    updates.item_code = itemCode;
  }

  if ("name" in body) {
    const name = String(body.name ?? "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "Item name cannot be blank." },
        { status: 400 }
      );
    }
    updates.name = name;
  }

  if ("category_id" in body) {
    updates.category_id = body.category_id ? String(body.category_id).trim() : null;
  }

  if ("stock_qty" in body) {
    const stockQty = Number(body.stock_qty);
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      return NextResponse.json(
        { error: "Stock quantity must be a whole number (0 or higher)." },
        { status: 400 }
      );
    }
    updates.stock_qty = stockQty;
  }

  if ("selling_price" in body) {
    const sellingPrice = Number(body.selling_price);
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
      return NextResponse.json(
        { error: "Selling price must be a valid number (0 or higher)." },
        { status: 400 }
      );
    }
    updates.selling_price = sellingPrice;
  }

  if ("hsn_code" in body) {
    updates.hsn_code = body.hsn_code ? String(body.hsn_code).trim() || null : null;
  }

  if ("gst_rate" in body) {
    const gstRaw =
      body.gst_rate === "" || body.gst_rate === null || body.gst_rate === undefined
        ? null
        : Number(body.gst_rate);
    if (gstRaw !== null && (!Number.isFinite(gstRaw) || gstRaw < 0 || gstRaw > 100)) {
      return NextResponse.json(
        { error: "GST rate must be blank or a number between 0 and 100." },
        { status: 400 }
      );
    }
    updates.gst_rate = gstRaw;
  }

  if ("confirm_piece_or_pack" in body) {
    updates.confirm_piece_or_pack = Boolean(body.confirm_piece_or_pack);
  }

  if ("is_active" in body) {
    updates.is_active = Boolean(body.is_active);
  }

  if (Object.keys(updates).length > 0) {
    const { error } = await auth.supabase
      .from("products")
      .update(updates)
      .eq("id", id);

    if (error) {
      const msg =
        error.code === "23505"
          ? "Another product already uses that item code (#). Pick a different code."
          : "Could not save changes. Check your inputs and try again.";
      return NextResponse.json(
        { error: msg },
        { status: error.code === "23505" ? 409 : 400 }
      );
    }
  }

  if ("bulk_tiers" in body) {
    const tierResult = parseBulkTiers(body.bulk_tiers);
    if (tierResult.error) {
      return NextResponse.json({ error: tierResult.error }, { status: 400 });
    }

    const { error: delErr } = await auth.supabase
      .from("bulk_price_tiers")
      .delete()
      .eq("product_id", id);

    if (delErr) {
      return NextResponse.json(
        { error: "Could not update bulk price tiers. Please try again." },
        { status: 500 }
      );
    }

    if (tierResult.tiers.length > 0) {
      const { error: insErr } = await auth.supabase
        .from("bulk_price_tiers")
        .insert(
          tierResult.tiers.map((t) => ({
            product_id: id,
            min_qty: t.min_qty,
            unit_price: t.unit_price,
          }))
        );
      if (insErr) {
        return NextResponse.json(
          { error: "Could not save new bulk price tiers. Please try again." },
          { status: 500 }
        );
      }
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: "Missing product ID." }, { status: 400 });
  }

  const { data: deleted, error } = await auth.supabase
    .from("products")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !deleted) {
    return NextResponse.json(
      {
        error:
          "Could not delete this product. It may already be deleted, or you can hide it instead.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
