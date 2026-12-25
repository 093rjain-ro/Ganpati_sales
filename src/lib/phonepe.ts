import crypto from "crypto";

const SANDBOX_AUTH_BASE = "https://api-preprod.phonepe.com/apis/pg-sandbox";
const SANDBOX_PG_BASE = "https://api-preprod.phonepe.com/apis/pg-sandbox";
const PROD_AUTH_BASE = "https://api.phonepe.com/apis/identity-manager";
const PROD_PG_BASE = "https://api.phonepe.com/apis/pg";

export const PHONEPE_EXPIRE_AFTER_SECONDS = 20 * 60;

let cachedToken: { token: string; expiresAtMs: number; key: string } | null = null;

export function isPhonePeConfigured(): boolean {
  return Boolean(
    process.env.PHONEPE_CLIENT_ID &&
      process.env.PHONEPE_CLIENT_SECRET &&
      process.env.PHONEPE_CLIENT_VERSION
  );
}

function getEndpoints() {
  const env = (process.env.PHONEPE_ENV || "sandbox").toLowerCase();
  const isProd = env === "production" || env === "prod";
  return {
    authBase: (
      process.env.PHONEPE_AUTH_BASE_URL ||
      (isProd ? PROD_AUTH_BASE : SANDBOX_AUTH_BASE)
    ).replace(/\/+$/, ""),
    pgBase: (
      process.env.PHONEPE_BASE_URL ||
      (isProd ? PROD_PG_BASE : SANDBOX_PG_BASE)
    ).replace(/\/+$/, ""),
  };
}

function getClientCredentials() {
  const clientId = process.env.PHONEPE_CLIENT_ID;
  const clientSecret = process.env.PHONEPE_CLIENT_SECRET;
  const clientVersion = process.env.PHONEPE_CLIENT_VERSION;
  if (!clientId || !clientSecret || !clientVersion) {
    throw new Error("PhonePe V2 credentials are not configured on this server.");
  }
  return { clientId, clientSecret, clientVersion };
}

export async function getPhonePeAccessToken(): Promise<string> {
  const { clientId, clientSecret, clientVersion } = getClientCredentials();
  const { authBase } = getEndpoints();
  const cacheKey = `${authBase}|${clientId}|${clientVersion}`;

  if (
    cachedToken &&
    cachedToken.key === cacheKey &&
    cachedToken.expiresAtMs > Date.now() + 60_000
  ) {
    return cachedToken.token;
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_version: clientVersion,
    client_secret: clientSecret,
    grant_type: "client_credentials",
  });

  const res = await fetch(`${authBase}/v1/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_at?: number;
    expires_in?: number;
    message?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      `PhonePe OAuth token failed (${res.status}): ${data.message || "Unknown error"}`
    );
  }

  // PhonePe returns expires_at (unix seconds) or expires_in (seconds)
  const expiresAtMs = data.expires_at
    ? data.expires_at * 1000
    : Date.now() + (data.expires_in ?? 900) * 1000;

  cachedToken = { token: data.access_token, expiresAtMs, key: cacheKey };
  return data.access_token;
}

/**
 * Verifies PhonePe Standard Checkout V2 webhook Authorization header.
 * PhonePe sends: SHA256("<username>:<password>") (hex digest).
 */
export function verifyPhonePeWebhookAuth(authHeader: string | null): boolean {
  const username = process.env.PHONEPE_WEBHOOK_USERNAME;
  const password = process.env.PHONEPE_WEBHOOK_PASSWORD;
  if (!username || !password || !authHeader) return false;

  const expected = crypto
    .createHash("sha256")
    .update(`${username}:${password}`)
    .digest("hex");

  const incoming = authHeader
    .trim()
    .replace(/^SHA256\s+/i, "")
    .trim()
    .toLowerCase();

  const bufA = Buffer.from(expected.toLowerCase(), "utf8");
  const bufB = Buffer.from(incoming, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function createPhonePePayment(params: {
  merchantOrderId: string;
  amountPaise: number;
  redirectUrl: string;
  message?: string;
}): Promise<{ redirectUrl: string; orderId: string | null; raw: unknown }> {
  const token = await getPhonePeAccessToken();
  const { pgBase } = getEndpoints();

  const res = await fetch(`${pgBase}/checkout/v2/pay`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `O-Bearer ${token}`,
      accept: "application/json",
    },
    body: JSON.stringify({
      merchantOrderId: params.merchantOrderId,
      amount: Math.round(params.amountPaise),
      expireAfter: PHONEPE_EXPIRE_AFTER_SECONDS,
      paymentFlow: {
        type: "PG_CHECKOUT",
        message: params.message || "Payment for Ganpati Sales order",
        merchantUrls: {
          redirectUrl: params.redirectUrl,
        },
      },
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    orderId?: string;
    state?: string;
    redirectUrl?: string;
    message?: string;
    code?: string;
  };

  if (!res.ok || !data.redirectUrl) {
    throw new Error(
      `PhonePe V2 checkout failed (${res.status}): ${data.message || data.code || "Unknown error"}`
    );
  }

  return {
    redirectUrl: data.redirectUrl,
    orderId: data.orderId ?? null,
    raw: data,
  };
}

export async function checkPhonePeOrderStatus(merchantOrderId: string): Promise<{
  state: "COMPLETED" | "FAILED" | "PENDING" | string;
  orderId: string | null;
  transactionId: string | null;
  raw: unknown;
}> {
  const token = await getPhonePeAccessToken();
  const { pgBase } = getEndpoints();

  const res = await fetch(
    `${pgBase}/checkout/v2/order/${encodeURIComponent(merchantOrderId)}/status`,
    {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `O-Bearer ${token}`,
        accept: "application/json",
      },
    }
  );

  const data = (await res.json().catch(() => ({}))) as {
    orderId?: string;
    state?: string;
    paymentDetails?: Array<{ transactionId?: string; state?: string }>;
  };

  const completedDetail = data.paymentDetails?.find((d) => d.state === "COMPLETED");
  const transactionId =
    completedDetail?.transactionId ??
    data.paymentDetails?.[0]?.transactionId ??
    data.orderId ??
    null;

  return {
    state: String(data.state ?? "PENDING").toUpperCase(),
    orderId: data.orderId ?? null,
    transactionId,
    raw: data,
  };
}
