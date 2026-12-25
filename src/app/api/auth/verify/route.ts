import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isSupabaseConfigured } from "@/lib/products";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_REGEX = /^\d{6,8}$/;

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

  let body: { email?: unknown; token?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request. Please enter the code and try again." },
      { status: 400 }
    );
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const token = typeof body.token === "string" ? body.token.trim() : "";

  if (!EMAIL_REGEX.test(email) || !OTP_REGEX.test(token)) {
    return NextResponse.json(
      { error: "Enter a valid email and the numeric code from your email." },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const ipOk = await checkRateLimit(`otp:verify:ip:${ip}`, 20, 600);
  const emailOk = await checkRateLimit(`otp:verify:email:${email}`, 8, 600);
  if (!ipOk || !emailOk) {
    return NextResponse.json(
      {
        error:
          "Too many wrong attempts. Please wait 10 minutes and request a new code.",
      },
      { status: 429 }
    );
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });

  if (error) {
    return NextResponse.json(
      {
        error:
          "That code is incorrect or expired. Double-check the email or request a new code.",
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
