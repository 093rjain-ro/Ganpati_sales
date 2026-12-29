import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/products";
import { isValidPincode } from "@/lib/delivery";
import { normalizeCartInput, priceCartOnServer } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not connected yet." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return NextResponse.json({ quotes: [] });
  }

  const { data, error } = await supabase
    .from("delivery_quote_requests")
    .select(
      "id, quote_type, pincode, items_summary, requested_items_text, subtotal_estimate, notes, status, quoted_charge, quoted_total, admin_note, created_at, updated_at"
    )
    .eq("user_id", userData.user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return NextResponse.json(
      { error: "Could not load your quote requests." },
      { status: 500 }
    );
  }

  return NextResponse.json({ quotes: data ?? [] });
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not connected yet." },
      { status: 503 }
    );
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server key is missing. Add SUPABASE_SECRET_KEY in .env.local." },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const allowed = await checkRateLimit(`delivery_quote:${ip}`, 8, 600);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many quote requests. Please wait a few minutes." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const quoteType = body.quote_type === "bulk" ? "bulk" : "delivery";
  const customerName = String(body.customer_name ?? "").trim().slice(0, 120);
  const phone = String(body.phone ?? "").trim().slice(0, 20);
  const email = String(body.email ?? "").trim().slice(0, 160) || null;
  const pincode = String(body.pincode ?? "").trim();
  const address = String(body.address ?? "").trim().slice(0, 500) || null;
  const notes = String(body.notes ?? "").trim().slice(0, 1000) || null;
  const requestedItemsText =
    String(body.requested_items_text ?? "").trim().slice(0, 2000) || null;
  const cartInput = normalizeCartInput(body.items);

  if (!customerName) {
    return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  }
  if (!/^[+\d\s-]{8,20}$/.test(phone)) {
    return NextResponse.json(
      { error: "Please enter a valid phone number." },
      { status: 400 }
    );
  }
  if (!isValidPincode(pincode)) {
    return NextResponse.json(
      { error: "Enter a valid 6-digit pincode." },
      { status: 400 }
    );
  }
  if (
    quoteType === "bulk" &&
    cartInput.length === 0 &&
    !requestedItemsText
  ) {
    return NextResponse.json(
      { error: "Please list the items and quantities you need a bulk quote for." },
      { status: 400 }
    );
  }

  try {
    const supabase = await createClient();
    const { data: userData } = await supabase.auth.getUser();
    const priced = await priceCartOnServer(supabase, cartInput);

    const itemsSummary = priced.items.map((item) => ({
      item_code: item.item_code,
      name: item.product_name,
      qty: item.qty,
      unit_price: item.unit_price,
      line_total: item.line_total,
    }));

    const { data, error } = await admin
      .from("delivery_quote_requests")
      .insert({
        user_id: userData.user?.id ?? null,
        quote_type: quoteType,
        customer_name: customerName,
        phone,
        email: email ?? userData.user?.email ?? null,
        pincode,
        address,
        items_summary: itemsSummary,
        requested_items_text: requestedItemsText,
        subtotal_estimate: priced.subtotal,
        notes,
        status: "open",
      })
      .select("id")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Could not save your quote request. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, id: data.id }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Could not submit your quote request right now." },
      { status: 500 }
    );
  }
}
