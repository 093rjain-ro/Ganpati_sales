import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/products";

export async function getCurrentUserWithRole() {
  if (!isSupabaseConfigured()) {
    return {
      configured: false as const,
      supabase: null,
      user: null,
      role: "guest" as const,
      isAdmin: false,
    };
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user ?? null;

  if (!user) {
    return {
      configured: true as const,
      supabase,
      user: null,
      role: "guest" as const,
      isAdmin: false,
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const role = profile?.role === "admin" ? ("admin" as const) : ("customer" as const);
  return {
    configured: true as const,
    supabase,
    user,
    role,
    isAdmin: role === "admin",
  };
}

export async function requireAdminApi() {
  const ctx = await getCurrentUserWithRole();
  if (!ctx.configured || !ctx.supabase) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Database is not connected yet. Check .env.local and restart the app." },
        { status: 503 }
      ),
    };
  }
  if (!ctx.user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Please sign in first to make admin changes." },
        { status: 401 }
      ),
    };
  }
  if (!ctx.isAdmin) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Only admin staff can perform this action." },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, supabase: ctx.supabase, user: ctx.user };
}
