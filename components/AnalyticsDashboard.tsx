"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { IconArrowRight, IconCalendar, IconChart, IconDownload, IconFilter, IconPackage, IconReceipt, IconStore, IconUsers, IconZap } from "@/components/Icons";
import { formatINR } from "@/lib/format";
import TrendLineChart, { type TrendPoint } from "@/components/charts/TrendLineChart";
import ActivityBarChart, { type BarPoint } from "@/components/charts/ActivityBarChart";
import StatusDonut from "@/components/charts/StatusDonut";
import ChartEmptyState from "@/components/charts/ChartEmptyState";
import { ErrorState, PageHeader } from "@/components/dashboard/DashboardPrimitives";

type DailyRow = { date: string; eventType: string; count: number; dailyUniqueVisitors: number };
type AnalyticsData = { events: Record<string, number>; uniqueVisitorsByEvent: Record<string, number>; comparison: { events: Record<string, number>; uniqueVisitorsByEvent: Record<string, number>; since: string; until: string }; total: number; uniqueVisitors: number; windowDays: number; timezone: string; source: string; daily: DailyRow[]; coupons: Array<{ couponId: string; code: string; redemptions: number; discountPaise: number }> | null; couponMessage: string | null };
type OverviewData = { daily: Array<{ date: string; label: string; orderRequests: number; requestValuePaise: number; paymentsPaise: number }>; statuses: Array<{ label: string; value: number; status: string }>; bestProducts: Array<{ name: string; units: number; valuePaise: number }>; kpis: { requestValuePaise: number; recordedPaymentPaise: number | null }; paymentLedgerAvailable: boolean };

const eventLabels: Record<string, string> = { store_view: "Store visits", product_view: "Product views", add_to_cart: "Cart additions", checkout_started: "Checkout starts", order_created: "Order requests", whatsapp_opened: "WhatsApp handoffs", seller_confirmation: "Seller confirmations" };
const colors = { store_view: "#1d4f3e", product_view: "#86b739", add_to_cart: "#d48a48", order_created: "#6f62a8" };
const statusColors: Record<string, string> = { NEW: "#d48a48", CONFIRMED: "#557eaf", PROCESSING: "#9275bb", COMPLETED: "#5f9d73", CANCELLED: "#a9aaa4" };
function formatDate(date: string) { return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00+05:30`)); }
function dayName(date: string) { return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" }).format(new Date(`${date}T12:00:00+05:30`)); }
function comparisonText(current: number, previous: number) { if (previous === 0 && current === 0) return "No activity in either period"; if (previous === 0) return "New activity vs prior period"; return `${current >= previous ? "↑" : "↓"} ${Math.abs(((current - previous) / previous) * 100).toFixed(1)}% vs prior period`; }

function downloadCsv(data: AnalyticsData, overview: OverviewData | null) {
  const rows = [["Date", "Store visits", "Product views", "Cart additions", "Checkout starts", "Order requests", "Recorded payments paise"]];
  const dates = new Set([...data.daily.map((row) => row.date), ...(overview?.daily ?? []).map((row) => row.date)]);
  for (const date of [...dates].sort()) {
    const event = (key: string) => data.daily.filter((row) => row.date === date && row.eventType === key).reduce((sum, row) => sum + row.count, 0);
    const order = overview?.daily.find((row) => row.date === date);
    rows.push([date, String(event("store_view")), String(event("product_view")), String(event("add_to_cart")), String(event("checkout_started")), String(order?.orderRequests ?? event("order_created")), String(order?.paymentsPaise ?? 0)]);
  }
  const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\n");
  const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); link.download = `beevo-analytics-${data.windowDays}d.csv`; link.click(); URL.revokeObjectURL(link.href);
}

export default function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true); setError(null); setOverviewError(null); setData(null); setOverview(null);
    const read = async (url: string) => { const response = await fetch(url, { credentials: "same-origin" }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error?.message ?? "Could not load workspace data"); return payload; };
    void read(`/api/analytics/?days=${days}`).then((payload) => { if (active) setData(payload as AnalyticsData); }).catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load analytics"); }).finally(() => { if (active) setLoading(false); });
    void read(`/api/dashboard/overview/?days=${days}`).then((payload) => { if (active) setOverview(payload as OverviewData); }).catch((reason) => { if (active) setOverviewError(reason instanceof Error ? reason.message : "Could not load order panels"); });
    return () => { active = false; };
  }, [days, retryKey]);

  const trend = useMemo<TrendPoint[]>(() => {
    if (!data) return [];
    const dates = [...new Set(data.daily.map((row) => row.date))].sort();
    return dates.map((date) => { const count = (eventType: string) => data.daily.filter((row) => row.date === date && row.eventType === eventType).reduce((sum, row) => sum + row.count, 0); const order = overview?.daily.find((row) => row.date === date); return { date, label: formatDate(date), storeViews: count("store_view"), productViews: count("product_view"), cartAdds: count("add_to_cart"), orderRequests: order?.orderRequests ?? count("order_created") }; });
  }, [data, overview]);
  const weekday = useMemo<BarPoint[]>(() => {
    if (!data) return [];
    const buckets = new Map<string, number>(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => [day, 0]));
    for (const row of data.daily) if (row.eventType === "store_view" || row.eventType === "order_created") buckets.set(dayName(row.date), (buckets.get(dayName(row.date)) ?? 0) + row.count);
    return [...buckets.entries()].map(([label, value]) => ({ label, value }));
  }, [data]);
  if (loading) return <div className="analytics-loading"><div className="skeleton-line wide" /><div className="skeleton-grid" /> <div className="skeleton-chart" /></div>;
  return <div className="analytics-workspace">
    <PageHeader eyebrow="Performance centre" title="Understand what moves your store" description={`Persisted storefront events and seller workspace records, reported in ${data?.timezone ?? "Asia/Kolkata"}. No estimated traffic or customer payment claims.`} icon={IconChart} actions={<div className="analytics-head-actions"><label className="date-control"><IconCalendar /><span>Reporting period</span><select value={days} onChange={(event) => setDays(Number(event.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label><button className="btn btn-dark" type="button" disabled={!data} onClick={() => data && downloadCsv(data, overview)}><IconDownload /> Export CSV</button></div>} />
    {error && <ErrorState message={error} onRetry={() => setRetryKey((current) => current + 1)} />}
    {overviewError && !error && <div className="form-message warning" role="status">Order and payment panels are unavailable: {overviewError} <button className="text-button" type="button" onClick={() => setRetryKey((current) => current + 1)}>Try again</button></div>}
    {data && <>
      <div className="analytics-kpi-strip"><article className="card analytics-kpi"><span className="metric-icon"><IconUsers /></span><strong>{data.uniqueVisitors.toLocaleString("en-IN")}</strong><small>Distinct store visitors</small><em>{comparisonText(data.uniqueVisitors, data.comparison.uniqueVisitorsByEvent.store_view ?? 0)}</em></article><article className="card analytics-kpi"><span className="metric-icon"><IconStore /></span><strong>{(data.events.store_view ?? 0).toLocaleString("en-IN")}</strong><small>Store visits</small><em>{comparisonText(data.events.store_view ?? 0, data.comparison.events.store_view ?? 0)}</em></article><article className="card analytics-kpi"><span className="metric-icon"><IconPackage /></span><strong>{(data.events.product_view ?? 0).toLocaleString("en-IN")}</strong><small>Product views</small><em>{comparisonText(data.events.product_view ?? 0, data.comparison.events.product_view ?? 0)}</em></article><article className="card analytics-kpi"><span className="metric-icon"><IconReceipt /></span><strong>{(data.events.order_created ?? 0).toLocaleString("en-IN")}</strong><small>Order requests</small><em>{comparisonText(data.events.order_created ?? 0, data.comparison.events.order_created ?? 0)} · not payments</em></article></div>
      <section className="analytics-section-grid"><article className="card analytics-panel analytics-panel-wide"><div className="panel-heading"><div><span className="overview-card-label">Journey over time</span><h2 className="h-md">Storefront performance</h2></div><span className="panel-period">{days} days · {data.timezone}</span></div><TrendLineChart data={trend} series={[{ key: "storeViews", label: "Store visits", color: colors.store_view }, { key: "productViews", label: "Product views", color: colors.product_view }, { key: "orderRequests", label: "Order requests", color: colors.order_created }]} emptyTitle="No storefront events yet" emptyDetail="Publish your store and share its link to begin recording activity." /></article><article className="card analytics-panel"><div className="panel-heading"><div><span className="overview-card-label">Conversion path</span><h2 className="h-md">Funnel</h2></div><IconFilter /></div><div className="analytics-funnel">{["store_view", "product_view", "add_to_cart", "order_created"].map((key, index) => { const value = key === "order_created" ? (overview?.kpis ? (overview.daily.reduce((sum, row) => sum + row.orderRequests, 0)) : data.events.order_created ?? 0) : data.events[key] ?? 0; const prior = index === 0 ? value : (["store_view", "product_view", "add_to_cart", "order_created"][index - 1] === "order_created" ? data.events.order_created ?? 0 : data.events[["store_view", "product_view", "add_to_cart", "order_created"][index - 1]] ?? 0); return <div className="funnel-row" key={key}><div><span>{eventLabels[key]}</span><strong>{value.toLocaleString("en-IN")}</strong></div><div className="funnel-track"><i style={{ width: `${Math.max((value / Math.max(data.events.store_view ?? value, 1)) * 100, value ? 4 : 0)}%` }} /></div><small>{index === 0 ? "Entry event" : `${prior ? ((value / prior) * 100).toFixed(1) : "0.0"}% from previous`}</small></div>; })}</div></article></section>
      <section className="analytics-section-grid"><article className="card analytics-panel"><div className="panel-heading"><div><span className="overview-card-label">Order operations</span><h2 className="h-md">Request statuses</h2></div><Link className="panel-link" href="/dashboard/orders/">Open orders <IconArrowRight /></Link></div>{overview ? <StatusDonut totalLabel="requests" slices={overview.statuses.map((slice) => ({ label: slice.label, value: slice.value, color: statusColors[slice.status] ?? "#a9aaa4" }))} /> : <ChartEmptyState detail="Status data will appear when the orders workspace is available." />}</article><article className="card analytics-panel"><div className="panel-heading"><div><span className="overview-card-label">Attention signals</span><h2 className="h-md">Weekday activity</h2></div><IconZap /></div><ActivityBarChart data={weekday} valueLabel="Events" /><p className="chart-note">Counts combine persisted store visits and order requests. They do not represent unique customers.</p></article><article className="card analytics-panel"><div className="panel-heading"><div><span className="overview-card-label">Catalogue signal</span><h2 className="h-md">Best-performing products</h2></div><Link className="panel-link" href="/dashboard/products/">Catalogue <IconArrowRight /></Link></div>{overview?.bestProducts?.length ? <div className="analytics-product-list">{overview.bestProducts.map((product, index) => <div key={`${product.name}-${index}`}><span className="rank">{String(index + 1).padStart(2, "0")}</span><span><strong>{product.name}</strong><small>{product.units} units requested</small></span><b>{formatINR(product.valuePaise)}</b></div>)}</div> : <ChartEmptyState detail="Product performance appears after persisted order requests." />}</article></section>
      <section className="analytics-section-grid"><article className="card analytics-panel"><div className="panel-heading"><div><span className="overview-card-label">Seller ledger</span><h2 className="h-md">Recorded payment trend</h2></div><span className="panel-disclaimer">Not BEEVO revenue</span></div>{overview?.paymentLedgerAvailable ? <TrendLineChart data={(overview.daily ?? []).map((row) => ({ date: row.date, label: row.label, recorded: row.paymentsPaise }))} series={[{ key: "recorded", label: "Seller-recorded payments", color: colors.order_created, currency: true }]} emptyTitle="No seller-recorded payments" emptyDetail="Payments entered by you against order requests will appear here." /> : <ChartEmptyState title="Seller ledger unavailable" detail="No payment metric is shown until the seller payment ledger is available." />}</article><article className="card analytics-panel"><div className="panel-heading"><div><span className="overview-card-label">Discounts</span><h2 className="h-md">Coupon performance</h2></div><Link className="panel-link" href="/dashboard/discounts/">Manage coupons <IconArrowRight /></Link></div>{data.coupons?.length ? <div className="coupon-list">{data.coupons.map((coupon) => <div key={coupon.couponId}><span><strong>{coupon.code}</strong><small>{coupon.redemptions} redemption{coupon.redemptions === 1 ? "" : "s"}</small></span><b>{formatINR(coupon.discountPaise)}</b></div>)}</div> : data.couponMessage ? <ChartEmptyState title="Coupon reporting unavailable" detail={data.couponMessage} /> : <ChartEmptyState title="No coupon redemptions" detail="Discount performance will appear after a customer uses one of your coupons." />}</article></section>
      <p className="analytics-source"><IconZap /> {data.source}. Order-request value, seller-recorded payments and BEEVO subscription revenue remain separate ledgers.</p>
    </>}
  </div>;
}
