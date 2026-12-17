"use client";

import { FormEvent, useEffect, useState } from "react";
import { formatINR } from "@/lib/format";
import { IconArchive, IconCheck, IconClock, IconPercent, IconPlus, IconShield } from "@/components/Icons";
import { ErrorState, PageHeader } from "@/components/dashboard/DashboardPrimitives";

type Discount = {
  id: string;
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  minimumSubtotalPaise: number;
  maxRedemptions: number | null;
  redemptionCount: number;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
};
const empty = { code: "", discountType: "percentage", discountValue: "10", minimumSubtotal: "", maxRedemptions: "", startsAt: "", expiresAt: "" };

function isoFromInput(value: string) { return value ? new Date(value).toISOString() : undefined; }
function dateLabel(value: string | null, fallback: string) { return value ? new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium" }) : fallback; }

export default function DiscountManager() {
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [form, setForm] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/discounts/", { credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message ?? "Could not load discounts");
      setDiscounts(data.discounts ?? []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load discounts"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);

  function update(key: keyof typeof empty, value: string) { setForm((current) => ({ ...current, [key]: value })); }
  async function create(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(null); setMessage(null);
    try {
      const response = await fetch("/api/discounts/", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ code: form.code, discountType: form.discountType, discountValue: Number(form.discountValue), minimumSubtotalPaise: form.minimumSubtotal ? Math.round(Number(form.minimumSubtotal) * 100) : 0, maxRedemptions: form.maxRedemptions ? Number(form.maxRedemptions) : null, startsAt: isoFromInput(form.startsAt), expiresAt: isoFromInput(form.expiresAt) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message ?? "Could not create discount");
      setForm(empty); setMessage("Discount created and ready for server-checked checkout."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not create discount"); }
    finally { setSaving(false); }
  }
  async function toggle(discount: Discount) {
    setError(null); setMessage(null);
    const response = await fetch(`/api/discounts/${discount.id}/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ isActive: !discount.isActive }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setError(data.error?.message ?? "Could not update discount"); else { setMessage(discount.isActive ? "Discount paused." : "Discount activated."); await load(); }
  }
  async function archive(discount: Discount) {
    if (!window.confirm(`Archive ${discount.code}? Existing order snapshots will remain unchanged.`)) return;
    const response = await fetch(`/api/discounts/${discount.id}/`, { method: "DELETE", credentials: "same-origin" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setError(data.error?.message ?? "Could not archive discount"); else { setMessage("Discount archived."); await load(); }
  }

  return <div className="discount-workspace">
    <PageHeader eyebrow="Commerce tools" title="Discounts" description="Create seller-owned codes. Eligibility, redemption limits and the final discount are checked inside the checkout transaction." icon={IconPercent} actions={<div className="dashboard-header-note"><IconShield /> No browser-side totals</div>} />
    {message && <div className="form-message success" role="status"><IconCheck /> {message}</div>}
    {error && <ErrorState message={error} onRetry={() => void load()} />}
    <div className="discount-layout">
      <form className="card discount-create" onSubmit={create}><span className="feat-icon"><IconPlus /></span><h2 className="h-md">Create a code</h2><p>Use a memorable code customers can enter at checkout. Values are stored in paise or whole percentage points.</p><div className="form-grid"><label className="full">Code<input value={form.code} onChange={(event) => update("code", event.target.value.toUpperCase())} placeholder="WELCOME10" maxLength={40} required /></label><label>Type<select value={form.discountType} onChange={(event) => update("discountType", event.target.value)}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label><label>{form.discountType === "percentage" ? "Percent off" : "Amount off in INR"}<input type="number" min="1" max={form.discountType === "percentage" ? 100 : 20000000} step={form.discountType === "percentage" ? 1 : 0.01} value={form.discountValue} onChange={(event) => update("discountValue", event.target.value)} required /></label><label>Minimum subtotal in INR <span className="optional">optional</span><input type="number" min="0" step="0.01" value={form.minimumSubtotal} onChange={(event) => update("minimumSubtotal", event.target.value)} placeholder="500" /></label><label>Maximum redemptions <span className="optional">optional</span><input type="number" min="1" step="1" value={form.maxRedemptions} onChange={(event) => update("maxRedemptions", event.target.value)} placeholder="Unlimited" /></label><label>Starts <span className="optional">optional</span><input type="datetime-local" value={form.startsAt} onChange={(event) => update("startsAt", event.target.value)} /></label><label>Expires <span className="optional">optional</span><input type="datetime-local" value={form.expiresAt} onChange={(event) => update("expiresAt", event.target.value)} /></label></div><button className="btn btn-lime" type="submit" disabled={saving}>{saving ? "Creating…" : "Create discount"} <IconPlus /></button></form>
      <section className="discount-list"><div className="section-heading"><span className="feat-icon"><IconPercent /></span><div><h2 className="h-md">Your codes</h2><p>Archived codes remain in the record but can no longer be redeemed.</p></div></div>{loading ? <div className="workspace-empty">Loading discounts…</div> : discounts.length === 0 ? <div className="workspace-empty card"><IconPercent /><h3>No discount codes yet.</h3><p>Create one when you have a real promotion to run.</p></div> : <div className="discount-cards">{discounts.map((discount) => <article className={`card discount-card ${!discount.isActive ? "is-inactive" : ""}`} key={discount.id}><div className="discount-card-top"><div><code>{discount.code}</code><span className={`status status-${discount.isActive ? "active" : "archived"}`}>{discount.isActive ? "active" : "archived"}</span></div><strong>{discount.discountType === "percentage" ? `${discount.discountValue}% off` : `${formatINR(discount.discountValue)} off`}</strong></div><dl><div><dt>Minimum</dt><dd>{discount.minimumSubtotalPaise ? formatINR(discount.minimumSubtotalPaise) : "None"}</dd></div><div><dt>Redemptions</dt><dd>{discount.redemptionCount}{discount.maxRedemptions ? ` / ${discount.maxRedemptions}` : ""}</dd></div><div><dt>Window</dt><dd>{dateLabel(discount.startsAt, "Immediately")} · {dateLabel(discount.expiresAt, "No expiry")}</dd></div></dl><div className="discount-card-actions"><button className="text-button" type="button" onClick={() => void toggle(discount)}>{discount.isActive ? "Pause" : "Activate"}</button><button className="icon-button danger" type="button" onClick={() => void archive(discount)} aria-label={`Archive ${discount.code}`}><IconArchive /></button></div></article>)}</div>}</section>
    </div>
    <p className="workspace-note"><IconClock /> Discounts reduce the seller-customer order total only after the server re-reads product prices and locks the coupon. They are not BEEVO subscription payments.</p>
  </div>;
}
