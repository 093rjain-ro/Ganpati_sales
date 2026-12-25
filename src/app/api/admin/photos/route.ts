import path from "node:path";
import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";

const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_FILES_PER_REQUEST = 50;

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Could not read uploaded files. Select fewer or smaller photos and try again." },
      { status: 400 }
    );
  }

  const explicitCode = String(formData.get("item_code") ?? "").trim();
  const files = formData
    .getAll("files")
    .filter((f): f is File => f instanceof File && f.size > 0);

  if (files.length === 0) {
    return NextResponse.json(
      { error: "Choose at least one JPG, PNG, or WebP photo before uploading." },
      { status: 400 }
    );
  }

  if (files.length > MAX_FILES_PER_REQUEST) {
    return NextResponse.json(
      {
        error: `Please upload up to ${MAX_FILES_PER_REQUEST} photos at a time so slow connections don't time out.`,
      },
      { status: 400 }
    );
  }

  const codesToLookup = [
    ...new Set(
      files.map((file) => {
        if (explicitCode && files.length === 1) return explicitCode;
        return path.parse(file.name).name.trim();
      })
    ),
  ].filter(Boolean);

  const { data: matchingProducts, error: lookupErr } = await auth.supabase
    .from("products")
    .select("id, item_code")
    .in("item_code", codesToLookup);

  if (lookupErr) {
    return NextResponse.json(
      { error: "Could not check product codes in the database. Please try again." },
      { status: 500 }
    );
  }

  const productByCode = new Map<string, string>();
  for (const p of matchingProducts ?? []) {
    productByCode.set(p.item_code, p.id);
  }

  const results: Array<{
    fileName: string;
    itemCode: string;
    status: "uploaded" | "skipped" | "error";
    message: string;
    imagePath?: string;
  }> = [];

  for (const file of files) {
    const itemCode =
      explicitCode && files.length === 1
        ? explicitCode
        : path.parse(file.name).name.trim();

    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      results.push({
        fileName: file.name,
        itemCode,
        status: "skipped",
        message: "Unsupported file type. Use JPG, PNG, or WebP.",
      });
      continue;
    }

    if (file.size > MAX_FILE_BYTES) {
      results.push({
        fileName: file.name,
        itemCode,
        status: "skipped",
        message: "File is larger than 5 MB. Compress it and upload again.",
      });
      continue;
    }

    const productId = productByCode.get(itemCode);
    if (!productId) {
      results.push({
        fileName: file.name,
        itemCode,
        status: "skipped",
        message: `No product found with code #${itemCode}. Rename the file to match an item code.`,
      });
      continue;
    }

    const safeCode = itemCode.replace(/[^a-zA-Z0-9_-]/g, "_");
    const storagePath = `${safeCode}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    const { error: uploadErr } = await auth.supabase.storage
      .from("product-images")
      .upload(storagePath, bytes, {
        contentType: file.type,
        upsert: true,
        cacheControl: "3600",
      });

    if (uploadErr) {
      results.push({
        fileName: file.name,
        itemCode,
        status: "error",
        message: "Storage upload failed. Check Supabase storage policies and try again.",
      });
      continue;
    }

    const { error: updateErr } = await auth.supabase
      .from("products")
      .update({ image_path: storagePath })
      .eq("id", productId);

    if (updateErr) {
      results.push({
        fileName: file.name,
        itemCode,
        status: "error",
        message: "Photo uploaded, but could not link it to the product. Try again.",
      });
      continue;
    }

    results.push({
      fileName: file.name,
      itemCode,
      status: "uploaded",
      message: `Linked to item #${itemCode}.`,
      imagePath: storagePath,
    });
  }

  return NextResponse.json({
    ok: true,
    uploadedCount: results.filter((r) => r.status === "uploaded").length,
    results,
  });
}
