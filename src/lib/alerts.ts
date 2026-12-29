type AlertPayload = {
  context: string;
  error: unknown;
  metadata?: Record<string, string | number | boolean | null | undefined>;
};

const recentAlerts = new Map<string, number>();
const DEDUPE_MS = 60_000;

function formatError(err: unknown): string {
  if (err instanceof Error) {
    return `${err.name}: ${err.message}`;
  }
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

/**
 * Logs structured error details on the server and optionally posts a concise
 * alert to ALERT_WEBHOOK_URL (Discord/Slack/Telegram/custom webhook).
 * Never throws and never includes secrets.
 */
export async function notifyErrorAlert({
  context,
  error,
  metadata,
}: AlertPayload): Promise<void> {
  const message = formatError(error).slice(0, 500);
  const timestamp = new Date().toISOString();

  console.error(
    JSON.stringify({
      level: "error",
      app: "ganpati-sales",
      context,
      message,
      metadata: metadata ?? {},
      timestamp,
    })
  );

  const webhookUrl = process.env.ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  const dedupeKey = `${context}:${message.slice(0, 80)}`;
  const now = Date.now();
  const last = recentAlerts.get(dedupeKey);
  if (last && now - last < DEDUPE_MS) return;
  recentAlerts.set(dedupeKey, now);

  if (recentAlerts.size > 200) {
    const firstKey = recentAlerts.keys().next().value;
    if (firstKey) recentAlerts.delete(firstKey);
  }

  const metaLines = Object.entries(metadata ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(" | ");

  const text = `[Ganpati Sales ERROR] ${context}\n${message}${metaLines ? `\n${metaLines}` : ""}\n${timestamp}`;

  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        content: text,
        context,
        message,
        metadata: metadata ?? {},
        timestamp,
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    // Never let alerting break request handling
  }
}
