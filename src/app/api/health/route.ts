import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";
import { isPhonePeConfigured } from "@/lib/phonepe";

export const dynamic = "force-dynamic";

export async function GET() {
  const timestamp = new Date().toISOString();
  const configured = isSupabaseConfigured();
  const hasAdminKey = Boolean(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  const checks = {
    supabase: configured,
    adminKey: hasAdminKey,
    phonepe: isPhonePeConfigured(),
    alerts: Boolean(process.env.ALERT_WEBHOOK_URL?.trim()),
    cronSecret: Boolean(process.env.CRON_SECRET?.trim()),
  };

  if (!configured) {
    return NextResponse.json(
      { ok: false, db: "unconfigured", checks, timestamp },
      { status: 503 }
    );
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("shop_settings")
      .select("id", { head: true, count: "exact" })
      .eq("id", 1);

    if (error) {
      return NextResponse.json(
        { ok: false, db: "error", checks, timestamp },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      db: "ok",
      checks,
      timestamp,
    });
  } catch {
    return NextResponse.json(
      { ok: false, db: "unreachable", checks, timestamp },
      { status: 503 }
    );
  }
}
