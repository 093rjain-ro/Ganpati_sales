import { createAdminClient } from "@/lib/supabase/admin";

const memoryStore = new Map<string, { count: number; resetAt: number }>();

/**
 * Rate-limits requests using Postgres RPC (shared across instances).
 * Falls back to a small in-memory map if SUPABASE_SERVICE_ROLE_KEY is not set.
 */
export async function checkRateLimit(
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<boolean> {
  const admin = createAdminClient();
  if (admin) {
    const { data, error } = await admin.rpc("check_rate_limit", {
      p_key: key,
      p_max: maxRequests,
      p_window_seconds: windowSeconds,
    });
    if (!error && typeof data === "boolean") {
      return data;
    }
  }

  const now = Date.now();
  const entry = memoryStore.get(key);
  if (!entry || entry.resetAt <= now) {
    memoryStore.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxRequests;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}
