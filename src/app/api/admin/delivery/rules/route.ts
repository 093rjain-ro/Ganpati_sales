import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { roundCurrency } from "@/lib/pricing";

const VALID_TYPES = ["flat", "zone", "weight", "free_above"] as const;

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("delivery_rules")
    .select("*")
    .order("priority", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: "Could not load delivery rules." },
      { status: 500 }
    );
  }

  return NextResponse.json({ rules: data ?? [] });
}

function parseRulePayload(body: Record<string, unknown>) {
  const name = String(body.name ?? "").trim().slice(0, 120);
  const ruleType = String(body.rule_type ?? "").trim();
  const zone = String(body.zone ?? "").trim().slice(0, 40) || null;
  const minWeight =
    body.min_weight_kg === "" || body.min_weight_kg === null || body.min_weight_kg === undefined
      ? null
      : Number(body.min_weight_kg);
  const maxWeight =
    body.max_weight_kg === "" || body.max_weight_kg === null || body.max_weight_kg === undefined
      ? null
      : Number(body.max_weight_kg);
  const minOrderAmount =
    body.min_order_amount === "" ||
    body.min_order_amount === null ||
    body.min_order_amount === undefined
      ? null
      : Number(body.min_order_amount);
  const charge = Number(body.charge ?? 0);
  const priority = Math.floor(Number(body.priority ?? 100));
  const isActive = body.is_active !== false;

  if (!name) return { error: "Enter a rule name." };
  if (!VALID_TYPES.includes(ruleType as (typeof VALID_TYPES)[number])) {
    return { error: "Invalid rule type." };
  }
  if (ruleType === "zone" && !zone) {
    return { error: "Zone rule needs a zone name (e.g. local, district, state)." };
  }
  if (ruleType === "free_above" && (minOrderAmount === null || !Number.isFinite(minOrderAmount) || minOrderAmount < 0)) {
    return { error: "Free-above rule needs a minimum order amount." };
  }
  if (minWeight !== null && (!Number.isFinite(minWeight) || minWeight < 0)) {
    return { error: "Minimum weight must be 0 or higher." };
  }
  if (maxWeight !== null && (!Number.isFinite(maxWeight) || maxWeight < 0)) {
    return { error: "Maximum weight must be 0 or higher." };
  }
  if (minWeight !== null && maxWeight !== null && maxWeight < minWeight) {
    return { error: "Maximum weight must be >= minimum weight." };
  }
  if (!Number.isFinite(charge) || charge < 0) {
    return { error: "Delivery charge must be 0 or higher." };
  }
  if (!Number.isFinite(priority)) {
    return { error: "Priority must be a number." };
  }

  return {
    data: {
      name,
      rule_type: ruleType,
      zone,
      min_weight_kg: minWeight,
      max_weight_kg: maxWeight,
      min_order_amount: minOrderAmount === null ? null : roundCurrency(minOrderAmount),
      charge: ruleType === "free_above" ? 0 : roundCurrency(charge),
      priority,
      is_active: isActive,
    },
  };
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

  const parsed = parseRulePayload(body);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("delivery_rules")
    .insert(parsed.data)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Could not create delivery rule." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, rule: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const id = String(body.id ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Missing rule id." }, { status: 400 });
  }

  // Allow quick toggle of is_active without sending full payload
  if (Object.keys(body).length === 2 && typeof body.is_active === "boolean") {
    const { data, error } = await auth.supabase
      .from("delivery_rules")
      .update({ is_active: body.is_active })
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Could not update delivery rule." },
        { status: 500 }
      );
    }
    return NextResponse.json({ ok: true, rule: data });
  }

  const parsed = parseRulePayload(body);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { data, error } = await auth.supabase
    .from("delivery_rules")
    .update(parsed.data)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "Could not update delivery rule." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, rule: data });
}

export async function DELETE(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "Missing rule id." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("delivery_rules")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json(
      { error: "Could not delete delivery rule." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
