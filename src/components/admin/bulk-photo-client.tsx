"use client";

import { useState } from "react";
import { Loader2, Upload, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type UploadResult = {
  fileName: string;
  itemCode: string;
  status: "uploaded" | "skipped" | "error";
  message: string;
};

function getStem(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return (dot > 0 ? fileName.slice(0, dot) : fileName).trim();
}

export function BulkPhotoClient() {
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<UploadResult[]>([]);

  async function handleUpload() {
    if (files.length === 0) return;
    setError(null);
    setResults([]);
    setUploading(true);

    try {
      // Upload in chunks of 10 so slow internet connections stay reliable
      const allResults: UploadResult[] = [];
      for (let i = 0; i < files.length; i += 10) {
        const fd = new FormData();
        files.slice(i, i + 10).forEach((f) => fd.append("files", f));
        const res = await fetch("/api/admin/photos", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? "Upload stopped. Try smaller batches of photos.");
          break;
        }
        allResults.push(...(data.results ?? []));
      }
      setResults(allResults);
      setFiles([]);
    } catch {
      setError("Network error while uploading photos. Please check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-3 p-6">
        <h2 className="text-lg font-semibold">Upload photos by item code</h2>
        <p className="text-sm text-[var(--muted-foreground)]">
          Name each photo after its item code — for example <code>1.jpg</code> or{" "}
          <code>27.png</code>. JPG, PNG, and WebP accepted (up to 5 MB each).
          Photos are never downloaded from the internet.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-5 text-base font-medium hover:bg-[var(--muted)]">
            <Upload className="h-5 w-5" aria-hidden="true" />
            Choose photos
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                setResults([]);
                setError(null);
                setFiles(Array.from(e.target.files ?? []));
              }}
            />
          </label>

          {files.length > 0 && (
            <Button onClick={handleUpload} disabled={uploading}>
              {uploading && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
              {uploading ? "Uploading..." : `Upload ${files.length} photo${files.length === 1 ? "" : "s"}`}
            </Button>
          )}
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

      {files.length > 0 && (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] bg-[var(--muted)]">
              <tr>
                <th className="px-3 py-2 font-medium">File</th>
                <th className="px-3 py-2 font-medium">Will match item #</th>
                <th className="px-3 py-2 font-medium">Size</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {files.map((f, idx) => (
                <tr key={idx}>
                  <td className="px-3 py-2">{f.name}</td>
                  <td className="px-3 py-2 font-medium">#{getStem(f.name)}</td>
                  <td className="px-3 py-2 text-[var(--muted-foreground)]">
                    {(f.size / 1024).toFixed(0)} KB
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {results.length > 0 && (
        <Card className="divide-y divide-[var(--border)]">
          {results.map((r, idx) => (
            <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="flex items-center gap-2">
                {r.status === "uploaded" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                )}
                <span className="font-medium">{r.fileName}</span>
                <span className="text-[var(--muted-foreground)]">— {r.message}</span>
              </div>
              <Badge
                variant={
                  r.status === "uploaded"
                    ? "success"
                    : r.status === "skipped"
                    ? "warning"
                    : "danger"
                }
              >
                {r.status}
              </Badge>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
