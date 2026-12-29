import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const TABLES = [
  "profiles",
  "categories",
  "products",
  "bulk_price_tiers",
  "shop_settings",
  "store_pages",
  "delivery_pincodes",
  "delivery_rules",
  "delivery_quote_requests",
  "orders",
  "order_items",
];

async function fetchAllRows(supabase, table) {
  const pageSize = 1000;
  const rows = [];
  let from = 0;

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Failed reading ${table}: ${error.message}`);
    }
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

function pruneOldBackups(baseDir, keepDays) {
  if (!fs.existsSync(baseDir) || keepDays <= 0) return 0;
  const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
  let removed = 0;
  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.name)) continue;
    const dirTime = Date.parse(`${entry.name}T00:00:00Z`);
    if (Number.isFinite(dirTime) && dirTime < cutoff) {
      fs.rmSync(path.join(baseDir, entry.name), { recursive: true, force: true });
      removed += 1;
    }
  }
  return removed;
}

function cleanSecretValue(raw) {
  let val = String(raw || "").trim();
  if (/^[A-Za-z0-9_]+\s*=/.test(val)) {
    val = val.slice(val.indexOf("=") + 1).trim();
  }
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  return val;
}

async function main() {
  loadEnvLocal();

  const url = cleanSecretValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceKey = cleanSecretValue(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  if (!url || !serviceKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in environment / .env.local."
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const today = new Date().toISOString().slice(0, 10);
  const backupsRoot = path.resolve(process.cwd(), "backups");
  const outDir = path.join(backupsRoot, today);
  fs.mkdirSync(outDir, { recursive: true });

  const counts = {};
  for (const table of TABLES) {
    const rows = await fetchAllRows(supabase, table);
    counts[table] = rows.length;
    fs.writeFileSync(
      path.join(outDir, `${table}.json`),
      JSON.stringify(rows, null, 2),
      "utf8"
    );
  }

  const manifest = {
    created_at: new Date().toISOString(),
    date: today,
    tables: counts,
  };
  fs.writeFileSync(
    path.join(outDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );

  const keepDays = Number(process.env.BACKUP_KEEP_DAYS || 30);
  const pruned = pruneOldBackups(backupsRoot, Number.isFinite(keepDays) ? keepDays : 30);

  console.log(`Backup written to ${outDir}`);
  console.log("Row counts:", counts);
  if (pruned > 0) console.log(`Pruned ${pruned} expired backup folder(s).`);
}

main().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});
