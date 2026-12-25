"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { ProductImage } from "@/components/product-image";
import type { Category } from "@/lib/products";

export type AdminProductFormData = {
  id?: string;
  item_code: string;
  name: string;
  category_id: string | null;
  stock_qty: number;
  selling_price: number;
  hsn_code: string | null;
  gst_rate: number | null;
  confirm_piece_or_pack: boolean;
  image_path: string | null;
  is_active: boolean;
  bulk_tiers: { min_qty: number; unit_price: number }[];
};

export function ProductForm({
  categories: initialCategories,
  initialProduct,
}: {
  categories: Category[];
  initialProduct?: AdminProductFormData;
}) {
  const router = useRouter();
  const isEdit = Boolean(initialProduct?.id);

  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);

  const [itemCode, setItemCode] = useState(initialProduct?.item_code ?? "");
  const [name, setName] = useState(initialProduct?.name ?? "");
  const [categoryId, setCategoryId] = useState(initialProduct?.category_id ?? "");
  const [stockQty, setStockQty] = useState(String(initialProduct?.stock_qty ?? 0));
  const [sellingPrice, setSellingPrice] = useState(
    initialProduct ? String(initialProduct.selling_price) : ""
  );
  const [hsnCode, setHsnCode] = useState(initialProduct?.hsn_code ?? "");
  const [gstRate, setGstRate] = useState(
    initialProduct?.gst_rate !== null && initialProduct?.gst_rate !== undefined
      ? String(initialProduct.gst_rate)
      : ""
  );
  const [confirmPack, setConfirmPack] = useState(
    Boolean(initialProduct?.confirm_piece_or_pack)
  );
  const [isActive, setIsActive] = useState(initialProduct?.is_active ?? true);
  const [imagePath, setImagePath] = useState<string | null>(
    initialProduct?.image_path ?? null
  );
  const [tiers, setTiers] = useState<Array<{ min_qty: string; unit_price: string }>>(
    (initialProduct?.bulk_tiers ?? []).map((t) => ({
      min_qty: String(t.min_qty),
      unit_price: String(t.unit_price),
    }))
  );

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleAddCategory() {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setAddingCategory(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not add category.");
        return;
      }
      setCategories((prev) =>
        [...prev.filter((c) => c.id !== data.category.id), data.category].sort((a, b) =>
          a.name.localeCompare(b.name)
        )
      );
      setCategoryId(data.category.id);
      setNewCategoryName("");
    } catch {
      setError("Network error while adding category. Please try again.");
    } finally {
      setAddingCategory(false);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);

    const payload = {
      item_code: itemCode.trim(),
      name: name.trim(),
      category_id: categoryId || null,
      stock_qty: Number(stockQty),
      selling_price: Number(sellingPrice),
      hsn_code: hsnCode.trim() || null,
      gst_rate: gstRate.trim() === "" ? null : Number(gstRate),
      confirm_piece_or_pack: confirmPack,
      is_active: isActive,
      bulk_tiers: tiers
        .filter((t) => t.min_qty.trim() !== "" || t.unit_price.trim() !== "")
        .map((t) => ({
          min_qty: Number(t.min_qty),
          unit_price: Number(t.unit_price),
        })),
    };

    try {
      const res = await fetch(
        isEdit ? `/api/admin/products/${initialProduct!.id}` : "/api/admin/products",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not save product. Check your inputs and try again.");
        return;
      }

      if (isEdit) {
        setSuccess("Saved! Product changes are live.");
        router.refresh();
      } else {
        router.push(`/admin/products/${data.id}`);
        router.refresh();
      }
    } catch {
      setError("Network error. Check your internet connection and try saving again.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoUpload(file: File | null) {
    if (!file || !isEdit) return;
    setUploadingPhoto(true);
    setError(null);
    setSuccess(null);
    try {
      const fd = new FormData();
      fd.append("item_code", itemCode.trim());
      fd.append("files", file);
      const res = await fetch("/api/admin/photos", { method: "POST", body: fd });
      const data = await res.json();
      const first = data.results?.[0];
      if (!res.ok || !first || first.status !== "uploaded") {
        setError(first?.message ?? data.error ?? "Could not upload photo. Try a JPG or PNG under 5 MB.");
        return;
      }
      setImagePath(first.imagePath ?? imagePath);
      setSuccess("Photo uploaded and linked to this product.");
      router.refresh();
    } catch {
      setError("Network error during upload. Please try again.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleDelete() {
    if (!isEdit) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/products/${initialProduct!.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not delete product.");
        setConfirmingDelete(false);
        return;
      }
      router.push("/admin/products");
      router.refresh();
    } catch {
      setError("Network error while deleting. Please try again.");
      setConfirmingDelete(false);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {success}
        </div>
      )}

      <Card className="space-y-4 p-5">
        <h2 className="text-lg font-semibold">Basic details</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="item_code" className="text-sm font-medium">
              Item code (#)
            </label>
            <Input
              id="item_code"
              required
              placeholder="e.g. 27"
              value={itemCode}
              onChange={(e) => setItemCode(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="category" className="text-sm font-medium">
              Category
            </label>
            <select
              id="category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="flex h-12 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Input
            placeholder="Need a new category? Type name here"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            className="flex-1 min-w-52"
          />
          <Button
            type="button"
            variant="outline"
            disabled={addingCategory || !newCategoryName.trim()}
            onClick={handleAddCategory}
          >
            {addingCategory ? "Adding..." : "Add category"}
          </Button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="name" className="text-sm font-medium">
            Item name
          </label>
          <Input
            id="name"
            required
            placeholder="Exact name from your shop list"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="price" className="text-sm font-medium">
              Selling price (₹)
            </label>
            <Input
              id="price"
              type="number"
              step="0.01"
              min="0"
              required
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="stock" className="text-sm font-medium">
              Stock quantity
            </label>
            <Input
              id="stock"
              type="number"
              step="1"
              min="0"
              required
              value={stockQty}
              onChange={(e) => setStockQty(e.target.value)}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="hsn" className="text-sm font-medium">
              HSN/SAC (optional)
            </label>
            <Input
              id="hsn"
              placeholder="Leave blank if not needed"
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="gst" className="text-sm font-medium">
              GST rate % (optional)
            </label>
            <Input
              id="gst"
              type="number"
              step="0.01"
              min="0"
              max="100"
              placeholder="e.g. 18 (or leave blank)"
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300"
            />
            Show this product in the shop (uncheck to hide)
          </label>

          <label className="flex items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              checked={confirmPack}
              onChange={(e) => setConfirmPack(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300"
            />
            Flag &ldquo;Confirm piece or pack&rdquo; (uncheck once verified)
          </label>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Bulk price tiers (optional)</h2>
            <p className="text-sm text-[var(--muted-foreground)]">
              Give a lower unit price when a customer buys more units.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setTiers((prev) => [...prev, { min_qty: "", unit_price: "" }])}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add tier
          </Button>
        </div>

        {tiers.length === 0 ? (
          <p className="text-sm text-[var(--muted-foreground)]">
            No bulk price tiers yet.
          </p>
        ) : (
          <div className="space-y-3">
            {tiers.map((tier, idx) => (
              <div key={idx} className="flex flex-wrap items-end gap-3">
                <div className="w-36 space-y-1">
                  <label className="text-xs font-medium text-[var(--muted-foreground)]">
                    Min quantity
                  </label>
                  <Input
                    type="number"
                    min="2"
                    step="1"
                    placeholder="e.g. 10"
                    value={tier.min_qty}
                    onChange={(e) =>
                      setTiers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, min_qty: e.target.value } : row
                        )
                      )
                    }
                  />
                </div>
                <div className="w-40 space-y-1">
                  <label className="text-xs font-medium text-[var(--muted-foreground)]">
                    Price each (₹)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 95"
                    value={tier.unit_price}
                    onChange={(e) =>
                      setTiers((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, unit_price: e.target.value } : row
                        )
                      )
                    }
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove tier"
                  onClick={() => setTiers((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-[var(--destructive)]" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {isEdit && (
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Product photo</h2>
          <div className="flex flex-wrap items-center gap-4">
            <div className="h-28 w-28 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--muted)]">
              <ProductImage
                imagePath={imagePath}
                alt={name}
                itemCode={itemCode || "item"}
              />
            </div>
            <div className="space-y-2">
              <label className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-4 text-sm font-medium hover:bg-[var(--muted)]">
                {uploadingPhoto ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-4 w-4" aria-hidden="true" />
                )}
                {uploadingPhoto ? "Uploading..." : "Upload photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploadingPhoto}
                  onChange={(e) => handlePhotoUpload(e.target.files?.[0] ?? null)}
                />
              </label>
              <p className="text-xs text-[var(--muted-foreground)]">
                JPG, PNG, or WebP (max 5 MB). Saved as #{itemCode}.
              </p>
            </div>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          {saving ? "Saving..." : isEdit ? "Save changes" : "Add product"}
        </Button>

        {isEdit && !confirmingDelete && (
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmingDelete(true)}
            className="text-[var(--destructive)] border-red-200 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete product
          </Button>
        )}
      </div>

      {isEdit && confirmingDelete && (
        <Card className="border-red-200 bg-red-50 p-4">
          <p className="text-sm font-medium text-red-900">
            Delete #{itemCode} &ldquo;{name}&rdquo;? This cannot be undone. (To
            keep it for later, uncheck &ldquo;Show this product in the shop&rdquo;
            instead.)
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deleting}
              onClick={handleDelete}
            >
              {deleting ? "Deleting..." : "Yes, delete permanently"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setConfirmingDelete(false)}
            >
              Cancel
            </Button>
          </div>
        </Card>
      )}
    </form>
  );
}
