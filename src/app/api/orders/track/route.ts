import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/products";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, "");
}

function matchesContact(
  contactInput: string,
  orderPhone: string,
  orderEmail: string
): boolean {
  const clean = contactInput.trim().toLowerCase();
  if (!clean) return false;
  if (clean.includes("@")) {
    return clean === orderEmail.trim().toLowerCase();
  }
  const inputDigits = normalizeDigits(clean);
  const phoneDigits = normalizeDigits(orderPhone);
  if (inputDigits.length < 6 || phoneDigits.length < 6) return false;
  return (
    phoneDigits === inputDigits ||
    phoneDigits.endsWith(inputDigits) ||
    inputDigits.endsWith(phoneDigits)
  );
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
      { error: "Server key is missing." },
      { status: 503 }
    );
  }

  const ip = getClientIp(request);
  const allowed = await checkRateLimit(`order_track:${ip}`, 15, 600);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many tracking requests. Please wait a few minutes." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const orderNumber = String(body.order_number ?? "")
    .trim()
    .toUpperCase()
    .slice(0, 32);
  const contact = String(body.contact ?? "").trim().slice(0, 160);

  if (!/^GS-\d{3,10}$/.test(orderNumber)) {
    return NextResponse.json(
      { error: "Enter a valid order number (for example GS-01001)." },
      { status: 400 }
    );
  }
  if (contact.length < 6) {
    return NextResponse.json(
      { error: "Enter the phone number or email used for the order." },
      { status: 400 }
    );
  }

  const { data: order, error } = await admin
    .from("orders")
    .select(
      "id, order_number, created_at, updated_at, order_status, payment_method, payment_status, return_status, refund_status, shipping_pincode, delivery_rule_label, subtotal, delivery_charge, total_amount, customer_phone, customer_email, order_items(item_code, product_name, qty)"
    )
    .eq("order_number", orderNumber)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "Could not look up that order right now." },
      { status: 500 }
    );
  }

  if (!order || !matchesContact(contact, order.customer_phone, order.customer_email)) {
    return NextResponse.json(
      { error: "No matching order found. Check the order number and phone/email." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    order: {
      id: order.id,
      order_number: order.order_number,
      created_at: order.created_at,
      updated_at: order.updated_at,
      order_status: order.order_status,
      payment_method: order.payment_method,
      payment_status: order.payment_status,
      return_status: order.return_status,
      refund_status: order.refund_status,
      shipping_pincode: order.shipping_pincode,
      delivery_rule_label: order.delivery_rule_label,
      subtotal: order.subtotal,
      delivery_charge: order.delivery_charge,
      total_amount: order.total_amount,
      items: order.order_items ?? [],
    },
  });
}
