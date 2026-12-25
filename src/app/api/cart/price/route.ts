import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { normalizeCartInput, priceCartOnServer } from "@/lib/pricing";
import { calculateDeliveryForServer, isValidPincode } from "@/lib/delivery";
import { isPhonePeConfigured } from "@/lib/phonepe";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not connected yet." },
      { status: 503 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const cartInput = normalizeCartInput(body.items);
  const pincode = String(body.pincode ?? "").trim();

  try {
    const supabase = await createClient();
    const priced = await priceCartOnServer(supabase, cartInput);

    let delivery = null;
    if (pincode) {
      if (!isValidPincode(pincode)) {
        return NextResponse.json(
          { error: "Enter a valid 6-digit pincode." },
          { status: 400 }
        );
      }
      delivery = await calculateDeliveryForServer(
        supabase,
        pincode,
        priced.subtotal,
        priced.totalWeightKg
      );
    }

    return NextResponse.json({
      ...priced,
      delivery,
      phonePeEnabled: isPhonePeConfigured(),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not calculate cart totals right now. Please try again." },
      { status: 500 }
    );
  }
}
