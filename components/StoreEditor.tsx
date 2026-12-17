"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { IconArrowUpRight, IconCheck, IconGlobe, IconImage, IconPalette, IconShield, IconStore } from "@/components/Icons";
import { ErrorState, PageHeader } from "@/components/dashboard/DashboardPrimitives";

type StoreData = { id: string; name: string; slug: string; businessName: string | null; description: string | null; whatsappNumber: string; contactEmail: string | null; contactPhone: string | null; lifecycleStatus: string; isPublished: boolean; logoPath: string | null };
type Settings = { announcement: string; tagline: string; showAnnouncement: boolean; updatedAt?: string };
type History = { id: string; old_slug: string; new_slug: string; changed_at: string };
type EditorData = { store: StoreData; settings: Settings; slugHistory: History[] };
const initialForm = { name: "", businessName: "", description: "", tagline: "", whatsappNumber: "", contactEmail: "", contactPhone: "", slug: "", announcement: "", showAnnouncement: true };

export default function StoreEditor() {
  const [data, setData] = useState<EditorData | null>(null);
  const [form, setForm] = useState(initialForm);
  const [logo, setLogo] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/store/settings/", { credentials: "same-origin" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error?.message ?? "Could not load store settings");
      setData(payload);
      setForm({ name: payload.store.name ?? "", businessName: payload.store.businessName ?? "", description: payload.store.description ?? "", tagline: payload.settings.tagline ?? "", whatsappNumber: payload.store.whatsappNumber ?? "", contactEmail: payload.store.contactEmail ?? "", contactPhone: payload.store.contactPhone ?? "", slug: payload.store.slug ?? "", announcement: payload.settings.announcement ?? "", showAnnouncement: payload.settings.showAnnouncement !== false });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load store settings"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  function update(key: keyof typeof initialForm, value: string | boolean) { setForm((current) => ({ ...current, [key]: value })); }
  async function save(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(null); setMessage(null);
    const response = await fetch("/api/store/settings/", { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(form) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) setError(payload.error?.message ?? "Could not save store settings");
    else { setMessage("Store settings saved."); await load(); }
    setSaving(false);
  }
  async function uploadLogo(event: FormEvent) {
    event.preventDefault(); if (!logo) return;
    setUploading(true); setError(null); setMessage(null);
    const body = new FormData(); body.set("file", logo);
    const response = await fetch("/api/onboarding/logo/", { method: "POST", credentials: "same-origin", body });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) setError(payload.error?.message ?? "Could not upload logo");
    else { setLogo(null); setMessage("Logo saved. It remains in private media storage until the published storefront serves it."); await load(); }
    setUploading(false);
  }
  if (loading && !data) return <div className="workspace-empty">Loading store editor…</div>;
  if (!data) return <ErrorState message={error ?? "Store editor unavailable."} onRetry={() => void load()} />;
  return <div className="store-editor-workspace">
    <PageHeader eyebrow="Store editor" title="Shape your storefront" description="Edit the one default BEEVO storefront template. Changes save to your store record and appear in the live preview after saving." icon={IconPalette} actions={<div className="workspace-actions"><Link className="btn btn-ghost" href="/dashboard/store/preview/"><IconGlobe /> Preview store</Link>{data.store.isPublished && <Link className="btn btn-lime" href={`/store/${data.store.slug}/`} target="_blank" rel="noreferrer"><IconArrowUpRight /> View storefront</Link>}</div>} />
    {message && <div className="form-message success" role="status"><IconCheck /> {message}</div>}
    {error && <ErrorState message={error} onRetry={() => void load()} />}
    <div className="store-editor-layout"><form className="card store-editor-form" onSubmit={save}><div className="form-section"><h2 className="h-md">Store identity</h2><p className="form-help">Your store keeps BEEVO&apos;s forest and lime identity. There is one default storefront template, not a theme gallery.</p><div className="form-grid"><label>Store name<input value={form.name} onChange={(event) => update("name", event.target.value)} required maxLength={120} /></label><label>Business name <span className="optional">optional</span><input value={form.businessName} onChange={(event) => update("businessName", event.target.value)} maxLength={120} /></label><label className="full">Tagline <span className="optional">optional</span><input value={form.tagline} onChange={(event) => update("tagline", event.target.value)} maxLength={180} placeholder="A short line under your store name" /></label><label className="full">Description <span className="optional">optional</span><textarea value={form.description} onChange={(event) => update("description", event.target.value)} maxLength={5000} rows={5} /></label><label className="full">Store URL<input value={form.slug} onChange={(event) => update("slug", event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/--+/g, "-").slice(0, 60))} required maxLength={60} /><small>Changing this creates a seller-visible slug history entry. The old URL is not silently reused.</small></label></div></div><div className="form-section"><h2 className="h-md">Announcement bar</h2><div className="form-grid"><label className="full">Announcement <span className="optional">optional</span><input value={form.announcement} onChange={(event) => update("announcement", event.target.value)} maxLength={240} placeholder="Free delivery over ₹999" /></label></div><label className="checkbox-label"><input type="checkbox" checked={form.showAnnouncement} onChange={(event) => update("showAnnouncement", event.target.checked)} /><span>Show this announcement on the storefront</span></label></div><div className="form-section"><h2 className="h-md">Contact handoff</h2><p className="form-help">WhatsApp remains the customer-order handoff. This does not collect customer payments.</p><div className="form-grid"><label>WhatsApp number<input value={form.whatsappNumber} onChange={(event) => update("whatsappNumber", event.target.value)} required inputMode="tel" /></label><label>Contact phone <span className="optional">optional</span><input value={form.contactPhone} onChange={(event) => update("contactPhone", event.target.value)} maxLength={30} /></label><label className="full">Contact email <span className="optional">optional</span><input type="email" value={form.contactEmail} onChange={(event) => update("contactEmail", event.target.value)} maxLength={254} /></label></div></div><div className="form-actions"><button className="btn btn-lime" type="submit" disabled={saving}>{saving ? "Saving…" : "Save store settings"} <IconCheck /></button></div></form>
      <aside className="store-editor-side"><section className="card store-live-preview"><div className="preview-label"><span><IconGlobe /> Live storefront preview</span><small>Saved values only</small></div><div className="preview-browser"><div className="preview-browser-bar"><i /><i /><i /><span>beevo.in/store/{form.slug || "your-store"}</span></div><div className="preview-store-hero"><span className="preview-mark"><IconStore /></span><div><small>BEEVO storefront</small><h2>{form.name || "Your store name"}</h2><p>{form.tagline || form.description || "Your customer-facing store description appears here."}</p></div></div>{form.showAnnouncement && form.announcement && <div className="preview-announcement">{form.announcement}</div>}<div className="preview-products"><span /><span /><span /></div><div className="preview-preview-note"><IconShield /> Server-backed catalogue preview</div></div><Link className="read-more" href="/dashboard/store/preview/">Open protected preview <IconArrowUpRight /></Link></section><section className="card logo-editor"><div className="section-heading"><span className="feat-icon"><IconImage /></span><div><h2 className="h-md">Store logo</h2><p>Upload a real JPG, PNG or WebP asset. It stays private in storage and is only eligible for a published store.</p></div></div><form className="asset-upload" onSubmit={uploadLogo}><label className="file-drop"><IconImage /><span>{logo?.name ?? "Choose a logo image"}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setLogo(event.target.files?.[0] ?? null)} /></label><button className="btn btn-dark" type="submit" disabled={!logo || uploading}>{uploading ? "Uploading…" : "Upload logo"}</button></form></section><section className="card slug-history"><div className="section-heading"><span className="feat-icon"><IconShield /></span><div><h2 className="h-md">URL history</h2><p>Only your store&apos;s saved changes are shown. Current URL: <strong>/{data.store.slug}</strong></p></div></div>{data.slugHistory.length ? <ul>{data.slugHistory.map((entry) => <li key={entry.id}><span>/{entry.old_slug} → /{entry.new_slug}</span><small>{new Date(entry.changed_at).toLocaleString("en-IN")}</small></li>)}</ul> : <p className="note">No slug changes have been recorded.</p>}</section></aside>
    </div>
  </div>;
}
