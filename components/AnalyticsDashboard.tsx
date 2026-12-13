"use client";

import { useEffect, useState } from "react";
import { IconChart, IconCheck, IconMessage, IconPackage, IconReceipt, IconShield, IconStore, IconZap } from "@/components/Icons";

const metrics = [
  ["store_view", "Store visits", IconStore],
  ["product_view", "Product views", IconPackage],
  ["add_to_cart", "Cart additions", IconChart],
  ["checkout_started", "Checkout starts", IconReceipt],
  ["order_created", "Order requests", IconCheck],
  ["whatsapp_opened", "WhatsApp handoffs", IconMessage],
  ["seller_confirmation", "Seller confirmations", IconShield],
] as const;

export default function AnalyticsDashboard() {
  const [data, setData] = useState<{ events: Record<string, number>; total: number; uniqueVisitors: number; windowDays: number; source: string } | null>(null);
  const [days, setDays] = useState(30);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void fetch(`/api/analytics/?days=${days}`, { credentials: "same-origin" }).then(async (response) => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error?.message ?? "Could not load analytics");
      if (active) setData(payload);
    }).catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load analytics"); });
    return () => { active = false; };
  }, [days]);
  return <div className="analytics-workspace"><div className="workspace-head"><div><span className="eyebrow"><IconChart /> Seller analytics</span><h1 className="h-lg" style={{ marginTop: 14 }}>What is happening in your store?</h1><p className="lead">Real persisted events from your tenant only. No estimated traffic, fabricated orders or customer payment metrics.</p></div><label className="analytics-window">Window<select value={days} onChange={(event) => setDays(Number(event.target.value))}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label></div>{error && <div className="form-message error" role="alert">{error}</div>}<div className="analytics-metric-grid">{metrics.map(([key, label, Icon]) => <article className="card analytics-metric" key={key}><Icon /><strong>{data?.events?.[key] ?? 0}</strong><span>{label}</span></article>)}</div><div className="card analytics-truth"><IconZap /><div><h2 className="h-md">Truthful measurement</h2><p>{data ? `${data.total} recorded events in the last ${data.windowDays} days. ${data.uniqueVisitors} is the largest per-day event visitor count available from the persisted event rollup.` : "Loading persisted analytics…"}</p><small>{data?.source ?? "Tenant-scoped server aggregation"}</small></div></div></div>;
}
