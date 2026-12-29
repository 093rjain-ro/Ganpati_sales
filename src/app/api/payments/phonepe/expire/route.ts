import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentUserWithRole } from "@/lib/auth";
import { checkPhonePeOrderStatus, isPhonePeConfigured } from "@/lib/phonepe";
import {
  PHONEPE_EXPIRY_MINUTES,
  reconcileExpiredPhonePeOrders,
} from "@/lib/phonepe-expiry";
import { notifyErrorAlert } from "@/lib/alerts";

export async function POST(request: Request) {
  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server key is missing." },
      { status: 503 }
    );
  }

  if (!isPhonePeConfigured()) {
    return NextResponse.json(
      { error: "PhonePe is not configured; refusing to expire orders without checking status." },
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

  try {
    const summary = await reconcileExpiredPhonePeOrders({
      admin,
      checkStatus: checkPhonePeOrderStatus,
      olderThanMinutes: PHONEPE_EXPIRY_MINUTES,
    });
    return NextResponse.json({ ok: true, ...summary });
  } catch (err) {
    await notifyErrorAlert({
      context: "phonepe.expire",
      error: err,
    });
    return NextResponse.json(
      { error: "Could not reconcile unpaid PhonePe orders." },
      { status: 500 }
    );
  }
}
