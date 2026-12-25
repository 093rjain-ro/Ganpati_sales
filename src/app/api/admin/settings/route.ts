import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";

export async function PATCH(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Could not read shop details. Try saving again." },
      { status: 400 }
    );
  }

  const shopName = String(body.shop_name ?? "").trim();
  const shopPincode = String(body.shop_pincode ?? "").trim();
  const gstin = String(body.gstin ?? "").trim().toUpperCase() || null;
  const address = String(body.address ?? "").trim() || null;
  const phone = String(body.phone ?? "").trim() || null;
  const email = String(body.email ?? "").trim() || null;

  if (!shopName) {
    return NextResponse.json(
      { error: "Enter the shop name before saving." },
      { status: 400 }
    );
  }
  if (!/^\d{6}$/.test(shopPincode)) {
    return NextResponse.json(
      { error: "Shop pincode must be a 6-digit number (for example 493445)." },
      { status: 400 }
    );
  }
  if (gstin && !/^[0-9A-Z]{15}$/.test(gstin)) {
    return NextResponse.json(
      { error: "GSTIN should be 15 letters/numbers, or leave it blank." },
      { status: 400 }
    );
  }

  const { error } = await auth.supabase.from("shop_settings").upsert(
    {
      id: 1,
      shop_name: shopName,
      shop_pincode: shopPincode,
      gstin,
      address,
      phone,
      email,
    },
    { onConflict: "id" }
  );

  if (error) {
    return NextResponse.json(
      { error: "Could not save shop details. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
