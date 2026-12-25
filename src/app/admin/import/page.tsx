import { CsvImportClient } from "@/components/admin/csv-import-client";

export const dynamic = "force-dynamic";

export default function AdminImportPage() {
  return (
    <div className="max-w-4xl space-y-4">
      <div>
        <h2 className="text-xl font-bold">Import products from CSV</h2>
        <p className="text-sm text-[var(--muted-foreground)]">
          Upload your spreadsheet to preview duplicates, missing values, and
          piece/pack flags before saving.
        </p>
      </div>
      <CsvImportClient />
    </div>
  );
}
