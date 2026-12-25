"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";

export type ShopSettingsData = {
  shop_name: string;
  shop_pincode: string;
  gstin: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
};

export function SettingsForm({ initial }: { initial: ShopSettingsData }) {
  const [shopName, setShopName] = useState(initial.shop_name);
  const [shopPincode, setShopPincode] = useState(initial.shop_pincode);
  const [gstin, setGstin] = useState(initial.gstin ?? "");
  const [address, setAddress] = useState(initial.address ?? "");
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [email, setEmail] = useState(initial.email ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shop_name: shopName,
          shop_pincode: shopPincode,
          gstin,
          address,
          phone,
          email,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not save shop details.");
        return;
      }
      setSuccess("Shop details saved.");
    } catch {
      setError("Network error while saving. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="shop_name" className="text-sm font-medium">
              Shop name
            </label>
            <Input
              id="shop_name"
              required
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="shop_pincode" className="text-sm font-medium">
              Shop pincode
            </label>
            <Input
              id="shop_pincode"
              required
              inputMode="numeric"
              maxLength={6}
              value={shopPincode}
              onChange={(e) => setShopPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="gstin" className="text-sm font-medium">
            GSTIN (optional)
          </label>
          <Input
            id="gstin"
            placeholder="15 characters, or leave blank"
            maxLength={15}
            value={gstin}
            onChange={(e) => setGstin(e.target.value.toUpperCase())}
          />
          <p className="text-xs text-[var(--muted-foreground)]">
            Shown on invoices only when filled.
          </p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="address" className="text-sm font-medium">
            Shop address
          </label>
          <Textarea
            id="address"
            rows={3}
            placeholder="Full street address, town, district, Chhattisgarh"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="phone" className="text-sm font-medium">
              Phone number
            </label>
            <Input
              id="phone"
              placeholder="Customer support number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-medium">
              Contact email
            </label>
            <Input
              id="email"
              type="email"
              placeholder="Shop email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>

        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          {saving ? "Saving..." : "Save shop details"}
        </Button>
      </form>
    </Card>
  );
}
