import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { roundCurrency } from "@/lib/pricing";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const updates: Record<string, unknown> = {};

  if (body.status !== undefined) {
    const status = String(body.status).trim();
    if (!["open", "quoted", "closed"].includes(status)) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }
    updates.status = status;
  }

  if (body.quoted_charge !== undefined) {
    if (body.quoted_charge === "" || body.quoted_charge === null) {
      updates.quoted_charge = null;
    } else {
      const num = Number(body.quoted_charge);
      if (!Number.isFinite(num) || num < 0) {
        return NextResponse.json(
          { error: "Quoted delivery charge must be 0 or higher." },
          { status: 400 }
        );
      }
      updates.quoted_charge = roundCurrency(num);
    }
  }

  if (body.quoted_total !== undefined) {
    if (body.quoted_total === "" || body.quoted_total === null) {
      updates.quoted_total = null;
    } else {
      const num = Number(body.quoted_total);
      if (!Number.isFinite(num) || num < 0) {
        return NextResponse.json(
          { error: "Quoted total must be 0 or higher." },
          { status: 400 }
        );
      }
      updates.quoted_total = roundCurrency(num);
    }
  }

  if (body.admin_note !== undefined) {
    updates.admin_note =
      String(body.admin_note ?? "").trim().slice(0, 600) || null;
  }

  const { data, error } = await auth.supabase
    .from("delivery_quote_requests")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Could not update quote request." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, quote: data });
}
