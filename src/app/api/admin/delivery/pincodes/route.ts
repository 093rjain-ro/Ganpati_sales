import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { isValidPincode } from "@/lib/delivery";

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("delivery_pincodes")
    .select("pincode, area_name, zone, is_serviceable, cod_allowed, updated_at")
    .order("pincode", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: "Could not load pincodes." },
      { status: 500 }
    );
  }

  return NextResponse.json({ pincodes: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  // Bulk upsert via text lines: "493445, Dhamtari, local" or just "493445"
  if (typeof body.bulk_text === "string") {
    const lines = body.bulk_text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const rows: {
      pincode: string;
      area_name: string;
      zone: string;
      is_serviceable: boolean;
      cod_allowed: boolean;
    }[] = [];
    const invalid: string[] = [];
    const defaultZone = String(body.zone ?? "state").trim() || "state";
    const defaultCod = body.cod_allowed !== false;

    for (const line of lines.slice(0, 1000)) {
      const parts = line.split(/[,\t]/).map((p) => p.trim());
      const pin = parts[0] ?? "";
      if (!isValidPincode(pin)) {
        invalid.push(line);
        continue;
      }
      rows.push({
        pincode: pin,
        area_name: (parts[1] ?? "").slice(0, 120),
        zone: (parts[2] || defaultZone).slice(0, 40),
        is_serviceable: true,
        cod_allowed: defaultCod,
      });
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "No valid 6-digit pincodes found." },
        { status: 400 }
      );
    }

    // Deduplicate by pincode (last wins)
    const unique = new Map<string, (typeof rows)[number]>();
    for (const r of rows) unique.set(r.pincode, r);

    const { error } = await auth.supabase
      .from("delivery_pincodes")
      .upsert(Array.from(unique.values()), { onConflict: "pincode" });

    if (error) {
      return NextResponse.json(
        { error: "Could not save pincodes. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      savedCount: unique.size,
      invalidCount: invalid.length,
    });
  }

  const pincode = String(body.pincode ?? "").trim();
  const areaName = String(body.area_name ?? "").trim().slice(0, 120);
  const zone = String(body.zone ?? "state").trim().slice(0, 40) || "state";
  const isServiceable = body.is_serviceable !== false;
  const codAllowed = body.cod_allowed !== false;

  if (!isValidPincode(pincode)) {
    return NextResponse.json(
      { error: "Pincode must be a 6-digit number (for example 493445)." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("delivery_pincodes")
    .upsert(
      {
        pincode,
        area_name: areaName,
        zone,
        is_serviceable: isServiceable,
        cod_allowed: codAllowed,
      },
      { onConflict: "pincode" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Could not save pincode." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, pincode: data });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const pincode = (searchParams.get("pincode") ?? "").trim();
  if (!isValidPincode(pincode)) {
    return NextResponse.json({ error: "Invalid pincode." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("delivery_pincodes")
    .delete()
    .eq("pincode", pincode);

  if (error) {
    return NextResponse.json(
      { error: "Could not delete pincode." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
