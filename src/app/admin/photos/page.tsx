import { BulkPhotoClient } from "@/components/admin/bulk-photo-client";

export const dynamic = "force-dynamic";

export default function AdminPhotosPage() {
  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h2 className="text-xl font-bold">Bulk photo upload</h2>
        <p className="text-sm text-[var(--muted-foreground)]">
          Upload many product photos at once. Each file matches the product with
          the same item code (#).
        </p>
      </div>
      <BulkPhotoClient />
    </div>
  );
}
