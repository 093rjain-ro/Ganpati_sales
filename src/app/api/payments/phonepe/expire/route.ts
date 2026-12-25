import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUserWithRole } from "@/lib/auth";

export async function POST(request: Request) {
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server key is missing." },
      { status: 503 }
    );
  }

  // Allow either a configured CRON_SECRET bearer token or an authenticated admin
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization") ?? "";
  const isCron = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  if (!isCron) {
    const ctx = await getCurrentUserWithRole();
    if (!ctx.user || !ctx.isAdmin) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
  }

  const { data, error } = await admin.rpc("expire_unpaid_orders", {
    p_older_than_minutes: 25,
  });

  if (error) {
    return NextResponse.json(
      { error: "Could not expire unpaid orders." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, expiredCount: Number(data ?? 0) });
}
