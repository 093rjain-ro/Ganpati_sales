import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isSupabaseConfigured } from "@/lib/products";
import { notifyErrorAlert } from "@/lib/alerts";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        error:
          "Login is not connected yet. Add your Supabase keys in .env.local and restart the app.",
      },
      { status: 503 }
    );
  }

  let body: { email?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request. Please enter your email and try again." },
      { status: 400 }
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_REGEX.test(email) || email.length > 254) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const ipOk = await checkRateLimit(`otp:send:ip:${ip}`, 10, 600);
  const emailOk = await checkRateLimit(`otp:send:email:${email}`, 3, 600);
  if (!ipOk || !emailOk) {
    return NextResponse.json(
      {
        error:
          "Too many code requests. Please wait 10 minutes before trying again.",
      },
      { status: 429 }
    );
  }

  const supabase = await createClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${appUrl}/auth/callback`,
    },
  });

  if (error) {
    await notifyErrorAlert({
      context: "auth.otp_send",
      error,
      metadata: { emailDomain: email.split("@")[1] ?? "unknown" },
    });
    return NextResponse.json(
      {
        error:
          "Could not send the login code right now. Check your email address and try again in a minute.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
