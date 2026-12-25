"use client";

import { useState } from "react";
import { Loader2, FileSpreadsheet, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatINR } from "@/lib/products";

type PreviewResponse = {
  summary: {
    validCount: number;
    newCount: number;
    updateCount: number;
    categoryCount: number;
    duplicateCount: number;
    issueCount: number;
    flaggedPackCount: number;
  };
  duplicates: string[];
  issues: string[];
  flaggedPack: string[];
  sample: Array<{
    item_code: string;
    name: string;
    category: string;
    stock_qty: number;
    selling_price: number;
    hsn_code: string | null;
    confirm_piece_or_pack: boolean;
  }>;
};

export function CsvImportClient() {
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  async function handleFileSelect(file: File | null) {
    setError(null);
    setResultMsg(null);
    setPreview(null);
    if (!file) return;

    setFileName(file.name);
    const text = await file.text();
    setCsvText(text);

    setLoading(true);
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText: text, mode: "preview" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not read this CSV file.");
        return;
      }
      setPreview(data);
    } catch {
      setError("Network error while checking CSV. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleCommit() {
    if (!csvText || !preview || preview.summary.validCount === 0) return;
    setError(null);
    setResultMsg(null);
    setImporting(true);
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, mode: "commit" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Import failed. Check the file and try again.");
        return;
      }
      setResultMsg(
        `Done! Saved ${data.importedCount} products. Skipped ${data.skippedDuplicates} duplicates and ${data.skippedIssues} rows with issues.`
      );
      setPreview(null);
      setCsvText("");
      setFileName("");
    } catch {
      setError("Network error during import. Please check your connection and try again.");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="p-6">
        <h2 className="text-lg font-semibold">Step 1: Choose products.csv</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Required headings: <code>#</code>, <code>Item name</code>,{" "}
          <code>Category</code>, <code>Quantity</code>,{" "}
          <code>Selling price</code>. <code>Amount</code> is ignored and{" "}
          <code>HSN/SAC</code> is optional. Nothing is changed until you click
          &ldquo;Import valid items&rdquo;.
        </p>

        <div className="mt-4">
          <label className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-5 text-base font-medium hover:bg-[var(--muted)]">
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            )}
            {loading ? "Checking file..." : fileName ? `Selected: ${fileName}` : "Choose CSV file"}
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              disabled={loading || importing}
              onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {resultMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{resultMsg}</span>
        </div>
      )}

      {preview && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card className="p-4">
              <div className="text-xs text-[var(--muted-foreground)]">Valid items</div>
              <div className="text-2xl font-bold">{preview.summary.validCount}</div>
              <div className="text-xs text-[var(--muted-foreground)]">
                {preview.summary.newCount} new · {preview.summary.updateCount} update
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[var(--muted-foreground)]">Duplicates</div>
              <div className="text-2xl font-bold">{preview.summary.duplicateCount}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[var(--muted-foreground)]">Missing / invalid</div>
              <div className="text-2xl font-bold">{preview.summary.issueCount}</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-[var(--muted-foreground)]">Pack check flags</div>
              <div className="text-2xl font-bold">{preview.summary.flaggedPackCount}</div>
            </Card>
          </div>

          {(preview.duplicates.length > 0 || preview.issues.length > 0) && (
            <Card className="space-y-3 border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                Review flagged rows before importing
              </div>
              {preview.duplicates.length > 0 && (
                <div>
                  <div className="font-medium">Duplicates (skipped):</div>
                  <ul className="mt-1 list-disc pl-5 space-y-0.5">
                    {preview.duplicates.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
              {preview.issues.length > 0 && (
                <div>
                  <div className="font-medium">Missing or invalid values:</div>
                  <ul className="mt-1 list-disc pl-5 space-y-0.5">
                    {preview.issues.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}

          {preview.sample.length > 0 && (
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border)] bg-[var(--muted)]">
                  <tr>
                    <th className="px-3 py-2 font-medium">#</th>
                    <th className="px-3 py-2 font-medium">Item name</th>
                    <th className="px-3 py-2 font-medium">Category</th>
                    <th className="px-3 py-2 font-medium">Stock</th>
                    <th className="px-3 py-2 font-medium">Price</th>
                    <th className="px-3 py-2 font-medium">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {preview.sample.map((row) => (
                    <tr key={row.item_code}>
                      <td className="px-3 py-2 font-medium">{row.item_code}</td>
                      <td className="px-3 py-2">{row.name}</td>
                      <td className="px-3 py-2 text-[var(--muted-foreground)]">
                        {row.category || "—"}
                      </td>
                      <td className="px-3 py-2">{row.stock_qty}</td>
                      <td className="px-3 py-2">{formatINR(row.selling_price)}</td>
                      <td className="px-3 py-2">
                        {row.confirm_piece_or_pack ? (
                          <Badge variant="warning">Piece/pack</Badge>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.summary.validCount > preview.sample.length && (
                <div className="border-t border-[var(--border)] px-3 py-2 text-xs text-[var(--muted-foreground)]">
                  Showing first {preview.sample.length} of {preview.summary.validCount} valid items.
                </div>
              )}
            </Card>
          )}

          <div className="flex flex-wrap gap-3">
            <Button
              disabled={importing || preview.summary.validCount === 0}
              onClick={handleCommit}
            >
              {importing && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
              {importing
                ? "Importing..."
                : `Step 2: Import ${preview.summary.validCount} valid items`}
            </Button>
            <Button
              variant="outline"
              disabled={importing}
              onClick={() => {
                setPreview(null);
                setCsvText("");
                setFileName("");
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
