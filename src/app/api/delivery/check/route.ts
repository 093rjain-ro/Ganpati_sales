import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { calculateDeliveryForServer, isValidPincode } from "@/lib/delivery";
import { normalizeCartInput, priceCartOnServer } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not connected yet." },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const allowed = await checkRateLimit(`delivery_check:${ip}`, 30, 60);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many pincode checks. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const pincode = String(body.pincode ?? "").trim();
  if (!isValidPincode(pincode)) {
    return NextResponse.json(
      { error: "Enter a valid 6-digit Chhattisgarh pincode." },
      { status: 400 }
    );
  }

  try {
    const supabase = await createClient();
    const cartInput = normalizeCartInput(body.items);

    let subtotal = Math.max(0, Number(body.subtotal ?? 0) || 0);
    let totalWeightKg = Math.max(0, Number(body.totalWeightKg ?? 0) || 0);

    if (cartInput.length > 0) {
      const priced = await priceCartOnServer(supabase, cartInput);
      subtotal = priced.subtotal;
      totalWeightKg = priced.totalWeightKg;
    }

    const evaluation = await calculateDeliveryForServer(
      supabase,
      pincode,
      subtotal,
      totalWeightKg
    );

    return NextResponse.json(evaluation);
  } catch {
    return NextResponse.json(
      { error: "Could not check delivery availability right now." },
      { status: 500 }
    );
  }
}
