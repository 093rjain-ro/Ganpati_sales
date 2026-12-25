import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const PACK_CONFIRM_REGEX = /\(\s*(?:10|10\s*pc|12|20|5\s*pcs)\s*\)/i;

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i++;
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function normHeader(h) {
  return h.trim().toLowerCase().replace(/\s+/g, " ");
}

function slugifyCategory(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseNumber(raw) {
  const cleaned = String(raw ?? "")
    .replace(/[₹,\s]/g, "")
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function findColumn(headers, matchers) {
  return headers.findIndex((h) => matchers.some((m) => m(h)));
}

async function main() {
  loadEnvLocal();

  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const fileArg = args.find((a) => !a.startsWith("--"));
  const csvPath = path.resolve(process.cwd(), fileArg ?? "products.csv");

  if (!fs.existsSync(csvPath)) {
    console.error(`File not found: ${csvPath}`);
    console.error("Place products.csv in the project folder or pass a path:");
    console.error("  node scripts/import-products.mjs path/to/products.csv --dry-run");
    process.exit(1);
  }

  const rows = parseCsv(fs.readFileSync(csvPath, "utf8"));
  if (rows.length < 2) {
    console.error("CSV has no product rows.");
    process.exit(1);
  }

  const headers = rows[0].map(normHeader);
  const colCode = findColumn(headers, [(h) => h === "#" || h === "code" || h === "item code"]);
  const colName = findColumn(headers, [(h) => h === "item name" || h === "name" || h === "product"]);
  const colCategory = findColumn(headers, [(h) => h === "category"]);
  const colQty = findColumn(headers, [(h) => h.startsWith("quantity") || h === "stock" || h === "qty"]);
  const colPrice = findColumn(headers, [(h) => h === "selling price" || h === "price"]);
  const colHsn = findColumn(headers, [(h) => h.startsWith("hsn")]);

  const missingCols = [];
  if (colCode === -1) missingCols.push("#");
  if (colName === -1) missingCols.push("Item name");
  if (colCategory === -1) missingCols.push("Category");
  if (colQty === -1) missingCols.push("Quantity");
  if (colPrice === -1) missingCols.push("Selling price");
  if (missingCols.length > 0) {
    console.error(`Missing required CSV columns: ${missingCols.join(", ")}`);
    console.error(`Found headers: ${rows[0].join(" | ")}`);
    process.exit(1);
  }

  const seenCodes = new Set();
  const duplicates = [];
  const issues = [];
  const flaggedPack = [];
  const validProducts = [];
  const categoryNames = new Set();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const lineNo = i + 1;
    const itemCode = String(r[colCode] ?? "").trim();
    const name = String(r[colName] ?? "").trim();
    const category = String(r[colCategory] ?? "").trim();
    const qtyNum = parseNumber(r[colQty]);
    const priceNum = parseNumber(r[colPrice]);
    const hsn = colHsn >= 0 ? String(r[colHsn] ?? "").trim() || null : null;

    if (!itemCode) {
      issues.push(`Line ${lineNo}: missing # (item code) — skipped`);
      continue;
    }
    if (!name) {
      issues.push(`Line ${lineNo} (#${itemCode}): missing Item name — skipped`);
      continue;
    }
    if (seenCodes.has(itemCode)) {
      duplicates.push(`Line ${lineNo}: duplicate item code #${itemCode}`);
      continue;
    }
    seenCodes.add(itemCode);

    if (priceNum === null || priceNum < 0) {
      issues.push(`Line ${lineNo} (#${itemCode}): invalid Selling price "${r[colPrice] ?? ""}" — skipped`);
      continue;
    }
    if (qtyNum === null || qtyNum < 0 || !Number.isInteger(qtyNum)) {
      issues.push(`Line ${lineNo} (#${itemCode}): invalid Quantity "${r[colQty] ?? ""}" (using 0)`);
    }

    const stockQty = qtyNum !== null && qtyNum >= 0 ? Math.trunc(qtyNum) : 0;
    const confirmPack = PACK_CONFIRM_REGEX.test(name);
    if (confirmPack) flaggedPack.push(`#${itemCode}: ${name}`);
    if (category) categoryNames.add(category);

    validProducts.push({
      item_code: itemCode,
      name,
      category,
      stock_qty: stockQty,
      selling_price: priceNum,
      hsn_code: hsn,
      confirm_piece_or_pack: confirmPack,
    });
  }

  console.log(`CSV summary for ${path.basename(csvPath)}:`);
  console.log(`- Valid products: ${validProducts.length}`);
  console.log(`- Categories: ${categoryNames.size}`);
  console.log(`- Flagged "confirm piece or pack": ${flaggedPack.length}`);
  console.log(`- Duplicate # rows: ${duplicates.length}`);
  console.log(`- Other missing/invalid values: ${issues.length}`);

  if (duplicates.length > 0) {
    console.log("\nDuplicates:");
    duplicates.slice(0, 20).forEach((d) => console.log("  " + d));
  }
  if (issues.length > 0) {
    console.log("\nIssues:");
    issues.slice(0, 20).forEach((x) => console.log("  " + x));
  }
  if (flaggedPack.length > 0) {
    console.log("\nConfirm piece or pack (first 15):");
    flaggedPack.slice(0, 15).forEach((p) => console.log("  " + p));
  }

  if (dryRun) {
    console.log("\nDry run complete. No database changes were made.");
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error("\nMissing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local.");
    console.error("Tip: run with --dry-run to preview CSV checks without connecting.");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Upsert categories
  const categoryRows = [...categoryNames]
    .sort((a, b) => a.localeCompare(b))
    .map((name, idx) => ({
      name,
      slug: slugifyCategory(name) || `category-${idx + 1}`,
      sort_order: idx,
    }));

  const categoryMap = new Map();
  if (categoryRows.length > 0) {
    const { data: catData, error: catErr } = await supabase
      .from("categories")
      .upsert(categoryRows, { onConflict: "slug" })
      .select("id, name");
    if (catErr) {
      console.error("Failed to save categories:", catErr.message);
      process.exit(1);
    }
    for (const c of catData ?? []) categoryMap.set(c.name, c.id);
  }

  // Upsert products in batches of 200
  const batchSize = 200;
  for (let i = 0; i < validProducts.length; i += batchSize) {
    const batch = validProducts.slice(i, i + batchSize).map((p) => ({
      item_code: p.item_code,
      name: p.name,
      category_id: p.category ? categoryMap.get(p.category) ?? null : null,
      stock_qty: p.stock_qty,
      selling_price: p.selling_price,
      hsn_code: p.hsn_code,
      confirm_piece_or_pack: p.confirm_piece_or_pack,
      is_active: true,
    }));

    const { error } = await supabase
      .from("products")
      .upsert(batch, { onConflict: "item_code" });
    if (error) {
      console.error(`Failed saving batch starting at row ${i + 1}:`, error.message);
      process.exit(1);
    }
    console.log(`Imported ${Math.min(i + batchSize, validProducts.length)}/${validProducts.length}`);
  }

  console.log("\nProduct import complete.");
}

main().catch((err) => {
  console.error("Import error:", err.message);
  process.exit(1);
});
