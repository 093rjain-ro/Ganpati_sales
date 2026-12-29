"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { formatINR } from "@/lib/products";
import type { DeliveryPincode, DeliveryRule, DeliveryRuleType } from "@/lib/delivery";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";

type QuoteRow = {
  id: string;
  quote_type?: "delivery" | "bulk";
  customer_name: string;
  phone: string;
  email: string | null;
  pincode: string;
  address: string | null;
  items_summary?: Array<{ item_code: string; name: string; qty: number; line_total?: number }>;
  requested_items_text?: string | null;
  subtotal_estimate: number;
  notes: string | null;
  status: "open" | "quoted" | "closed";
  quoted_charge: number | null;
  quoted_total?: number | null;
  admin_note: string | null;
  created_at: string;
};

export function DeliveryManager({
  initialPincodes,
  initialRules,
  initialQuotes,
}: {
  initialPincodes: DeliveryPincode[];
  initialRules: DeliveryRule[];
  initialQuotes: QuoteRow[];
}) {
  const router = useRouter();
  const [pincodes, setPincodes] = useState(initialPincodes);
  const [rules, setRules] = useState(initialRules);
  const [quotes, setQuotes] = useState(initialQuotes);

  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Single pincode form
  const [newPin, setNewPin] = useState("");
  const [newArea, setNewArea] = useState("");
  const [newZone, setNewZone] = useState("state");
  const [newCod, setNewCod] = useState(true);

  // Bulk pincode paste
  const [bulkText, setBulkText] = useState("");
  const [bulkZone, setBulkZone] = useState("state");
  const [bulkCod, setBulkCod] = useState(true);

  // New rule form
  const [ruleName, setRuleName] = useState("");
  const [ruleType, setRuleType] = useState<DeliveryRuleType>("flat");
  const [ruleZone, setRuleZone] = useState("");
  const [ruleMinW, setRuleMinW] = useState("");
  const [ruleMaxW, setRuleMaxW] = useState("");
  const [ruleMinAmt, setRuleMinAmt] = useState("");
  const [ruleCharge, setRuleCharge] = useState("0");
  const [rulePriority, setRulePriority] = useState("100");

  async function saveSinglePincode(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/admin/delivery/pincodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pincode: newPin.trim(),
        area_name: newArea.trim(),
        zone: newZone.trim() || "state",
        is_serviceable: true,
        cod_allowed: newCod,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error ?? "Could not save pincode.");
      return;
    }
    setPincodes((prev) => {
      const rest = prev.filter((p) => p.pincode !== data.pincode.pincode);
      return [...rest, data.pincode].sort((a, b) => a.pincode.localeCompare(b.pincode));
    });
    setNewPin("");
    setNewArea("");
    setMsg(`Saved pincode ${data.pincode.pincode}.`);
  }

  async function saveBulkPincodes(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/admin/delivery/pincodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bulk_text: bulkText,
        zone: bulkZone.trim() || "state",
        cod_allowed: bulkCod,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error ?? "Bulk save failed.");
      return;
    }
    setBulkText("");
    setMsg(
      `Saved ${data.savedCount} pincode(s).${
        data.invalidCount > 0 ? ` Skipped ${data.invalidCount} invalid line(s).` : ""
      }`
    );
    const refresh = await fetch("/api/admin/delivery/pincodes");
    if (refresh.ok) {
      const refreshed = await refresh.json();
      setPincodes(refreshed.pincodes ?? []);
    }
    router.refresh();
  }

  async function togglePincodeField(
    pin: DeliveryPincode,
    field: "is_serviceable" | "cod_allowed"
  ) {
    const next = { ...pin, [field]: !pin[field] };
    const res = await fetch("/api/admin/delivery/pincodes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(next),
    });
    if (res.ok) {
      setPincodes((prev) =>
        prev.map((p) => (p.pincode === pin.pincode ? next : p))
      );
    }
  }

  async function deletePincode(pincode: string) {
    if (!window.confirm(`Remove pincode ${pincode}?`)) return;
    const res = await fetch(
      `/api/admin/delivery/pincodes?pincode=${encodeURIComponent(pincode)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setPincodes((prev) => prev.filter((p) => p.pincode !== pincode));
    }
  }

  async function addRule(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    const res = await fetch("/api/admin/delivery/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: ruleName,
        rule_type: ruleType,
        zone: ruleZone,
        min_weight_kg: ruleMinW,
        max_weight_kg: ruleMaxW,
        min_order_amount: ruleMinAmt,
        charge: ruleType === "free_above" ? 0 : ruleCharge,
        priority: rulePriority,
        is_active: true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error ?? "Could not add delivery rule.");
      return;
    }
    setRules((prev) =>
      [...prev, data.rule].sort((a, b) => a.priority - b.priority)
    );
    setRuleName("");
    setRuleZone("");
    setRuleMinW("");
    setRuleMaxW("");
    setRuleMinAmt("");
    setRuleCharge("0");
    setMsg(`Added delivery rule "${data.rule.name}".`);
  }

  async function toggleRule(rule: DeliveryRule) {
    const res = await fetch("/api/admin/delivery/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, is_active: !rule.is_active }),
    });
    if (res.ok) {
      setRules((prev) =>
        prev.map((r) => (r.id === rule.id ? { ...r, is_active: !r.is_active } : r))
      );
    }
  }

  async function deleteRule(id: string) {
    if (!window.confirm("Delete this delivery rule?")) return;
    const res = await fetch(`/api/admin/delivery/rules?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setRules((prev) => prev.filter((r) => r.id !== id));
    }
  }

  const [quoteEdits, setQuoteEdits] = useState<
    Record<string, { quoted_charge: string; quoted_total: string; admin_note: string }>
  >({});

  function getQuoteDraft(q: QuoteRow) {
    return (
      quoteEdits[q.id] ?? {
        quoted_charge: q.quoted_charge !== null && q.quoted_charge !== undefined ? String(q.quoted_charge) : "",
        quoted_total: q.quoted_total !== null && q.quoted_total !== undefined ? String(q.quoted_total) : "",
        admin_note: q.admin_note ?? "",
      }
    );
  }

  function setQuoteDraft(
    id: string,
    q: QuoteRow,
    patch: Partial<{ quoted_charge: string; quoted_total: string; admin_note: string }>
  ) {
    const current = getQuoteDraft(q);
    setQuoteEdits((prev) => ({ ...prev, [id]: { ...current, ...patch } }));
  }

  async function updateQuote(
    id: string,
    patch: {
      status?: QuoteRow["status"];
      quoted_charge?: number | null;
      quoted_total?: number | null;
      admin_note?: string;
    }
  ) {
    setMsg(null);
    setErr(null);
    const res = await fetch(`/api/admin/delivery/quotes/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(data.error ?? "Could not update quote.");
      return;
    }
    setQuotes((prev) => prev.map((q) => (q.id === id ? data.quote : q)));
    setMsg("Quote updated.");
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Chhattisgarh Delivery &amp; Pincodes</h2>
        <p className="text-sm text-[var(--muted-foreground)]">
          Rule evaluation order: <strong>free_above</strong> →{" "}
          <strong>weight</strong> → <strong>zone</strong> → <strong>flat</strong>.
          If nothing matches, customers can send a delivery quote request.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {err}
        </div>
      )}

      {/* Delivery Rules */}
      <Card className="space-y-4 p-5">
        <h3 className="text-lg font-semibold">Delivery charge rules</h3>

        <form onSubmit={addRule} className="grid gap-3 rounded-lg bg-[var(--muted)] p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            required
            value={ruleName}
            onChange={(e) => setRuleName(e.target.value)}
            placeholder="Rule name (e.g. Local ₹50)"
            className="bg-white"
          />
          <select
            value={ruleType}
            onChange={(e) => setRuleType(e.target.value as DeliveryRuleType)}
            className="h-12 rounded-lg border border-[var(--border)] bg-white px-3 text-sm"
          >
            <option value="flat">Flat charge</option>
            <option value="zone">Zone charge</option>
            <option value="weight">Weight range (kg)</option>
            <option value="free_above">Free above amount</option>
          </select>
          <Input
            value={ruleZone}
            onChange={(e) => setRuleZone(e.target.value)}
            placeholder="Zone (optional, e.g. local)"
            className="bg-white"
          />
          <Input
            type="number"
            min="0"
            step="0.01"
            value={ruleMinAmt}
            onChange={(e) => setRuleMinAmt(e.target.value)}
            placeholder="Min order ₹ (optional)"
            className="bg-white"
          />
          {ruleType === "weight" && (
            <>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={ruleMinW}
                onChange={(e) => setRuleMinW(e.target.value)}
                placeholder="Min weight (kg)"
                className="bg-white"
              />
              <Input
                type="number"
                min="0"
                step="0.01"
                value={ruleMaxW}
                onChange={(e) => setRuleMaxW(e.target.value)}
                placeholder="Max weight (kg)"
                className="bg-white"
              />
            </>
          )}
          <Input
            type="number"
            min="0"
            step="0.01"
            disabled={ruleType === "free_above"}
            value={ruleType === "free_above" ? "0" : ruleCharge}
            onChange={(e) => setRuleCharge(e.target.value)}
            placeholder="Charge ₹"
            className="bg-white"
          />
          <Input
            type="number"
            value={rulePriority}
            onChange={(e) => setRulePriority(e.target.value)}
            placeholder="Priority (lower first)"
            className="bg-white"
          />
          <Button type="submit" size="sm" className="h-12">
            Add rule
          </Button>
        </form>

        {rules.length === 0 ? (
          <p className="text-sm text-[var(--muted-foreground)]">
            No delivery rules yet. Until you add a rule, all pincodes will ask for a
            delivery quote.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                  <th className="py-2 pr-3">Rule</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Condition</th>
                  <th className="py-2 pr-3">Charge</th>
                  <th className="py-2 pr-3">Priority</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-medium">{r.name}</td>
                    <td className="py-2.5 pr-3">
                      <Badge variant="outline">{r.rule_type}</Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-[var(--muted-foreground)]">
                      {r.zone ? `zone=${r.zone} ` : ""}
                      {r.min_weight_kg !== null || r.max_weight_kg !== null
                        ? `${r.min_weight_kg ?? 0}–${r.max_weight_kg ?? "∞"} kg `
                        : ""}
                      {r.min_order_amount !== null
                        ? `≥ ${formatINR(r.min_order_amount)}`
                        : ""}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">
                      {r.rule_type === "free_above" ? "Free" : formatINR(r.charge)}
                    </td>
                    <td className="py-2.5 pr-3">{r.priority}</td>
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => toggleRule(r)}
                        className="text-xs underline"
                      >
                        <Badge variant={r.is_active ? "success" : "default"}>
                          {r.is_active ? "Active" : "Paused"}
                        </Badge>
                      </button>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => deleteRule(r.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-red-50 hover:text-[var(--destructive)]"
                        aria-label="Delete rule"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Pincodes */}
      <Card className="space-y-4 p-5">
        <h3 className="text-lg font-semibold">
          Serviceable pincodes ({pincodes.length})
        </h3>

        <form onSubmit={saveSinglePincode} className="flex flex-wrap items-end gap-2">
          <Input
            required
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="493445"
            className="w-32"
          />
          <Input
            value={newArea}
            onChange={(e) => setNewArea(e.target.value)}
            placeholder="Area / town"
            className="w-44"
          />
          <Input
            value={newZone}
            onChange={(e) => setNewZone(e.target.value)}
            placeholder="Zone (local/district/state)"
            className="w-44"
          />
          <label className="inline-flex h-12 items-center gap-2 px-2 text-sm">
            <input
              type="checkbox"
              checked={newCod}
              onChange={(e) => setNewCod(e.target.checked)}
            />
            COD
          </label>
          <Button type="submit" size="sm" className="h-12">
            Save pincode
          </Button>
        </form>

        <form onSubmit={saveBulkPincodes} className="space-y-2 rounded-lg bg-[var(--muted)] p-4">
          <div className="text-sm font-medium">
            Bulk add pincodes (one per line: <code>pincode, area, zone</code>)
          </div>
          <Textarea
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={"493445, Dhamtari, local\n492001, Raipur, state\n495001, Bilaspur, state"}
            className="bg-white font-mono text-xs"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={bulkZone}
              onChange={(e) => setBulkZone(e.target.value)}
              placeholder="Default zone"
              className="h-10 w-36 bg-white text-sm"
            />
            <label className="inline-flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                checked={bulkCod}
                onChange={(e) => setBulkCod(e.target.checked)}
              />
              Allow COD
            </label>
            <Button type="submit" size="sm" variant="outline" className="bg-white">
              Import list
            </Button>
          </div>
        </form>

        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                <th className="py-2 pr-3">Pincode</th>
                <th className="py-2 pr-3">Area</th>
                <th className="py-2 pr-3">Zone</th>
                <th className="py-2 pr-3">Active</th>
                <th className="py-2 pr-3">COD</th>
                <th className="py-2 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {pincodes.map((p) => (
                <tr key={p.pincode}>
                  <td className="py-2 pr-3 font-mono font-medium">{p.pincode}</td>
                  <td className="py-2 pr-3">{p.area_name || "—"}</td>
                  <td className="py-2 pr-3">{p.zone}</td>
                  <td className="py-2 pr-3">
                    <button type="button" onClick={() => togglePincodeField(p, "is_serviceable")}>
                      <Badge variant={p.is_serviceable ? "success" : "danger"}>
                        {p.is_serviceable ? "Yes" : "Paused"}
                      </Badge>
                    </button>
                  </td>
                  <td className="py-2 pr-3">
                    <button type="button" onClick={() => togglePincodeField(p, "cod_allowed")}>
                      <Badge variant={p.cod_allowed ? "success" : "outline"}>
                        {p.cod_allowed ? "Allowed" : "Prepaid"}
                      </Badge>
                    </button>
                  </td>
                  <td className="py-2 text-right">
                    <button
                      type="button"
                      onClick={() => deletePincode(p.pincode)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-red-50 hover:text-[var(--destructive)]"
                      aria-label={`Delete ${p.pincode}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Bulk & Delivery Quote Requests */}
      <Card className="space-y-4 p-5">
        <h3 className="text-lg font-semibold">
          Bulk &amp; delivery quote requests ({quotes.length})
        </h3>
        {quotes.length === 0 ? (
          <p className="text-sm text-[var(--muted-foreground)]">
            No quote requests yet.
          </p>
        ) : (
          <div className="space-y-3">
            {quotes.map((q) => {
              const draft = getQuoteDraft(q);
              return (
                <div
                  key={q.id}
                  className="space-y-3 rounded-lg border border-[var(--border)] p-4 text-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{q.customer_name}</span>
                        <Badge variant="outline">
                          {q.quote_type === "bulk" ? "Bulk quote" : "Delivery quote"}
                        </Badge>
                        <Badge
                          variant={
                            q.status === "open"
                              ? "warning"
                              : q.status === "quoted"
                              ? "success"
                              : "default"
                          }
                        >
                          {q.status}
                        </Badge>
                        <span className="font-mono text-xs">{q.pincode}</span>
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Phone: {q.phone}
                        {q.email ? ` · ${q.email}` : ""} · Est. cart:{" "}
                        {formatINR(q.subtotal_estimate)} ·{" "}
                        {new Date(q.created_at).toLocaleString("en-IN")}
                      </p>
                      {q.address && <p className="text-xs">{q.address}</p>}
                      {q.requested_items_text && (
                        <p className="text-xs text-[var(--foreground)]">
                          <strong>Requested items:</strong> {q.requested_items_text}
                        </p>
                      )}
                      {Array.isArray(q.items_summary) && q.items_summary.length > 0 && (
                        <p className="text-xs text-[var(--muted-foreground)]">
                          Cart:{" "}
                          {q.items_summary
                            .map((it) => `${it.qty}× #${it.item_code} ${it.name}`)
                            .join(", ")}
                        </p>
                      )}
                      {q.notes && (
                        <p className="text-xs text-[var(--muted-foreground)]">
                          Note: {q.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-2 rounded-lg bg-[var(--muted)] p-3 sm:grid-cols-4 sm:items-end">
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        Quoted items total (₹)
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={draft.quoted_total}
                        onChange={(e) =>
                          setQuoteDraft(q.id, q, { quoted_total: e.target.value })
                        }
                        placeholder="Optional"
                        className="h-9 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        Quoted delivery (₹)
                      </label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        value={draft.quoted_charge}
                        onChange={(e) =>
                          setQuoteDraft(q.id, q, { quoted_charge: e.target.value })
                        }
                        placeholder="Optional"
                        className="h-9 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        Reply note to customer
                      </label>
                      <Input
                        value={draft.admin_note}
                        onChange={(e) =>
                          setQuoteDraft(q.id, q, { admin_note: e.target.value })
                        }
                        placeholder="Dispatch / price note"
                        className="h-9 bg-white text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          updateQuote(q.id, {
                            status: "quoted",
                            quoted_charge:
                              draft.quoted_charge === ""
                                ? null
                                : Number(draft.quoted_charge),
                            quoted_total:
                              draft.quoted_total === ""
                                ? null
                                : Number(draft.quoted_total),
                            admin_note: draft.admin_note,
                          })
                        }
                      >
                        Save &amp; quote
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => updateQuote(q.id, { status: "closed" })}
                      >
                        Close
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
