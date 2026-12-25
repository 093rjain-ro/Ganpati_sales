export const PACK_CONFIRM_REGEX = /\(\s*(?:10|10\s*pc|12|20|5\s*pcs)\s*\)/i;

export function needsPieceOrPackConfirm(name: string): boolean {
  return PACK_CONFIRM_REGEX.test(name);
}

export function slugifyCategory(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatINR(value: number | string): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

export function getProductImageUrl(imagePath: string | null): string | null {
  if (!imagePath) return null;
  if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
    return imagePath;
  }
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base}/storage/v1/object/public/product-images/${encodeURIComponent(
    imagePath
  ).replace(/%2F/g, "/")}`;
}

export type Category = {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
};

export type Product = {
  id: string;
  item_code: string;
  name: string;
  category_id: string | null;
  stock_qty: number;
  selling_price: number;
  hsn_code: string | null;
  gst_rate: number | null;
  weight_kg?: number;
  confirm_piece_or_pack: boolean;
  image_path: string | null;
  is_active: boolean;
  categories?: { id: string; name: string; slug: string } | null;
};
