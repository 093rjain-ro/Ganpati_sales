import { PACK_CONFIRM_REGEX, slugifyCategory } from "@/lib/products";

export type ParsedCsvProduct = {
  item_code: string;
  name: string;
  category: string;
  category_slug: string | null;
  stock_qty: number;
  selling_price: number;
  hsn_code: string | null;
  confirm_piece_or_pack: boolean;
};

export type CsvImportPreview = {
  validProducts: ParsedCsvProduct[];
  categories: { name: string; slug: string; sort_order: number }[];
  duplicates: string[];
  issues: string[];
  flaggedPack: string[];
  error?: string;
};

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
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

function normHeader(h: string): string {
  return h.trim().toLowerCase().replace(/\s+/g, " ");
}

function parseNumber(raw: string | undefined): number | null {
  const cleaned = String(raw ?? "")
    .replace(/[₹,\s]/g, "")
    .trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function findColumn(headers: string[], matchers: Array<(h: string) => boolean>) {
  return headers.findIndex((h) => matchers.some((m) => m(h)));
}

export function parseProductsCsv(text: string): CsvImportPreview {
  const empty: CsvImportPreview = {
    validProducts: [],
    categories: [],
    duplicates: [],
    issues: [],
    flaggedPack: [],
  };

  const rows = parseCsvRows(text);
  if (rows.length < 2) {
    return {
      ...empty,
      error: "This CSV file has no product rows. Add at least one row below the header.",
    };
  }

  const headers = rows[0].map(normHeader);
  const colCode = findColumn(headers, [(h) => h === "#" || h === "code" || h === "item code"]);
  const colName = findColumn(headers, [(h) => h === "item name" || h === "name" || h === "product"]);
  const colCategory = findColumn(headers, [(h) => h === "category"]);
  const colQty = findColumn(headers, [(h) => h.startsWith("quantity") || h === "stock" || h === "qty"]);
  const colPrice = findColumn(headers, [(h) => h === "selling price" || h === "price"]);
  const colHsn = findColumn(headers, [(h) => h.startsWith("hsn")]);

  const missingCols: string[] = [];
  if (colCode === -1) missingCols.push("#");
  if (colName === -1) missingCols.push("Item name");
  if (colCategory === -1) missingCols.push("Category");
  if (colQty === -1) missingCols.push("Quantity");
  if (colPrice === -1) missingCols.push("Selling price");
  if (missingCols.length > 0) {
    return {
      ...empty,
      error: `Missing required columns: ${missingCols.join(", ")}. Make sure the first row has the expected headings.`,
    };
  }

  const seenCodes = new Set<string>();
  const duplicates: string[] = [];
  const issues: string[] = [];
  const flaggedPack: string[] = [];
  const validProducts: ParsedCsvProduct[] = [];
  const categoryNames = new Set<string>();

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
      issues.push(`Row ${lineNo}: missing # (item code) — skipped.`);
      continue;
    }
    if (!name) {
      issues.push(`Row ${lineNo} (#${itemCode}): missing Item name — skipped.`);
      continue;
    }
    if (seenCodes.has(itemCode)) {
      duplicates.push(`Row ${lineNo}: duplicate item code #${itemCode} — skipped.`);
      continue;
    }
    seenCodes.add(itemCode);

    if (priceNum === null || priceNum < 0) {
      issues.push(
        `Row ${lineNo} (#${itemCode}): missing or invalid Selling price "${r[colPrice] ?? ""}" — skipped.`
      );
      continue;
    }
    if (qtyNum === null || qtyNum < 0 || !Number.isInteger(qtyNum)) {
      issues.push(
        `Row ${lineNo} (#${itemCode}): missing or invalid Quantity "${r[colQty] ?? ""}" — will save as 0.`
      );
    }

    const stockQty = qtyNum !== null && qtyNum >= 0 ? Math.trunc(qtyNum) : 0;
    const confirmPack = PACK_CONFIRM_REGEX.test(name);
    if (confirmPack) flaggedPack.push(`#${itemCode}: ${name}`);
    const catSlug = category ? slugifyCategory(category) : null;
    if (category && catSlug) categoryNames.add(category);

    validProducts.push({
      item_code: itemCode,
      name,
      category,
      category_slug: catSlug,
      stock_qty: stockQty,
      selling_price: priceNum,
      hsn_code: hsn,
      confirm_piece_or_pack: confirmPack,
    });
  }

  const categories = [...categoryNames]
    .sort((a, b) => a.localeCompare(b))
    .map((name, idx) => ({
      name,
      slug: slugifyCategory(name) || `category-${idx + 1}`,
      sort_order: idx,
    }));

  return { validProducts, categories, duplicates, issues, flaggedPack };
}
