"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { IconArrowRight, IconChart, IconPackage, IconReceipt, IconStore } from "@/components/Icons";
import TrendLineChart from "@/components/charts/TrendLineChart";
import { dateTime, money, responseError, sellerFetch } from "@/lib/seller-api";
import { SellerButton, SellerError, SellerLoading, SellerMetric, SellerPageHeader, SellerPanel, SellerStatus, SellerTable } from "./SellerUI";

type Overview = {
  windowDays: number;
  timezone: string;
  kpis: { orderRequests: number; requestValuePaise: number; recordedPaymentPaise: number | null; outstandingPaise: number | null };
  daily: Array<{ date: string; label: string; orderRequests: number; requestValuePaise: number; paymentsPaise: number; storeViews: number; productViews: number; cartAdds: number; checkoutStarts: number; whatsappHandoffs: number }>;
  funnel: Array<{ label: string; value: number }>;
  statuses: Array<{ label: string; value: number; status: string }>;
  bestProducts: Array<{ name: string; orders: number; units: number; valuePaise: number }>;
  recentOrders: Array<{ id: string; public_reference: string; status: string; total_paise: number; created_at: string; customer_name_snapshot: string }>;
  products: Array<{ id: string; name: string; base_price_paise: number; publication_status: string; available: boolean; updated_at: string }>;
  store: { id: string; name: string; slug: string; lifecycleStatus: string; isPublished: boolean };
  paymentLedgerAvailable: boolean;
  paymentLedgerMessage: string | null;
};

export default function SellerOverview() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true); setError(null);
    sellerFetch<Overview>(`/api/dashboard/overview/?days=${days}`).then(setData).catch((reason) => setError(responseError(reason))).finally(() => setLoading(false));
  }, [days]);
  useEffect(() => { load(); }, [load]);

  if (loading && !data) return <div className="seller-content"><SellerPageHeader eyebrow="Command centre" title="Your store at a glance" description="Authoritative order requests, seller-recorded payments and persisted storefront events." /><SellerLoading rows={8} /></div>;
  return <div className="seller-content">
    <SellerPageHeader eyebrow="Command centre" title="Your store at a glance" description={data ? `Last ${data.windowDays} days · ${data.timezone}` : "A clear view of the work that needs your attention."} actions={<label className="seller-select-label">Window<select value={days} onChange={(event) => setDays(Number(event.target.value))}><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option></select></label>} />
    {error && <SellerError message={error} retry={load} />}
    {data && <>
      <div className="seller-metrics-grid">
        <SellerMetric label="Order requests" value={data.kpis.orderRequests.toLocaleString("en-IN")} detail="Cancelled requests excluded" href="/dashboard/orders/" />
        <SellerMetric label="Request value" value={money(data.kpis.requestValuePaise)} detail="Server-calculated order totals" tone="dark" href="/dashboard/orders/" />
        <SellerMetric label="Recorded payments" value={data.paymentLedgerAvailable ? money(data.kpis.recordedPaymentPaise) : "Unavailable"} detail={data.paymentLedgerAvailable ? "Manual seller ledger" : "Migration required"} tone="lime" href="/dashboard/orders/" />
        <SellerMetric label="Outstanding" value={data.paymentLedgerAvailable ? money(data.kpis.outstandingPaise) : "Unavailable"} detail={data.paymentLedgerAvailable ? "Request value less ledger" : "No estimate shown"} tone={data.paymentLedgerAvailable && (data.kpis.outstandingPaise ?? 0) > 0 ? "warning" : "default"} href="/dashboard/orders/" />
      </div>
      {!data.paymentLedgerAvailable && <p className="seller-data-note">{data.paymentLedgerMessage}</p>}
      <div className="seller-overview-grid">
        <SellerPanel title="Requests and payments" description="Payments are recorded by you after a customer pays you directly; they are not collected by BEEVO." className="seller-panel-chart"><TrendLineChart data={data.daily} series={[{ key: "requestValuePaise", label: "Request value", color: "var(--chart-forest)", currency: true }, { key: "paymentsPaise", label: "Recorded payments", color: "var(--chart-lime)", currency: true }]} emptyTitle="No order or payment activity" emptyDetail="When customers send order requests and you record payments, the period trend will appear here." /></SellerPanel>
        <SellerPanel title="Store activity" description="Persisted analytics events for this window."><div className="seller-funnel-list">{data.funnel.map((item, index) => <div key={item.label} className="seller-funnel-row"><span><i style={{ width: `${Math.max(5, 100 - index * 13)}%` }} />{item.label}</span><strong>{item.value.toLocaleString("en-IN")}</strong></div>)}</div><Link className="seller-panel-link" href="/dashboard/analytics/">Open analytics <IconArrowRight /></Link></SellerPanel>
      </div>
      <div className="seller-three-grid">
        <SellerPanel title="Recent orders" actions={<Link className="seller-panel-link" href="/dashboard/orders/">View all <IconArrowRight /></Link>}>
          {data.recentOrders.length ? <SellerTable minWidth={560}><thead><tr><th>Reference</th><th>Customer</th><th>Total</th><th>Status</th></tr></thead><tbody>{data.recentOrders.map((order) => <tr key={order.id}><td><Link className="seller-table-link" href={`/dashboard/orders/${order.id}/`}>{order.public_reference}</Link><small>{dateTime(order.created_at)}</small></td><td>{order.customer_name_snapshot}</td><td>{money(order.total_paise)}</td><td><SellerStatus value={order.status} /></td></tr>)}</tbody></SellerTable> : <p className="seller-muted">No order requests in this window.</p>}
        </SellerPanel>
        <SellerPanel title="Products to review" actions={<Link className="seller-panel-link" href="/dashboard/products/">Catalogue <IconArrowRight /></Link>}>
          {data.products.length ? <div className="seller-compact-list">{data.products.slice(0, 6).map((product) => <Link key={product.id} href={`/dashboard/products/${product.id}/`}><span className="seller-list-icon"><IconPackage /></span><span><strong>{product.name}</strong><small>{money(product.base_price_paise)} · updated {dateTime(product.updated_at)}</small></span><SellerStatus value={product.publication_status} /></Link>)}</div> : <div className="seller-inline-empty"><IconPackage /><p>Your catalogue is empty.</p><SellerButton href="/dashboard/products/new/" variant="lime">Add a product</SellerButton></div>}
        </SellerPanel>
        <SellerPanel title="Store health" actions={<Link className="seller-panel-link" href="/dashboard/store/">Manage <IconArrowRight /></Link>}><div className="seller-health-list"><div><span><IconStore /> Publication</span><SellerStatus value={data.store.isPublished ? "published" : data.store.lifecycleStatus} /></div><div><span><IconReceipt /> Subscription access</span><SellerStatus value="active" /></div><div><span><IconChart /> Analytics source</span><strong>Persisted</strong></div></div><Link className="seller-health-link" href={`/store/${encodeURIComponent(data.store.slug)}/`} target="_blank" rel="noreferrer">Open {data.store.name} <IconArrowRight /></Link></SellerPanel>
      </div>
      <SellerPanel title="Best products in this window" description="Based on non-cancelled order item snapshots; no fabricated inventory or review metrics."><div className="seller-ranking-list">{data.bestProducts.length ? data.bestProducts.map((product, index) => <div key={product.name}><b>{index + 1}</b><span><strong>{product.name}</strong><small>{product.units} unit{product.units === 1 ? "" : "s"} · {product.orders} order line{product.orders === 1 ? "" : "s"}</small></span><strong>{money(product.valuePaise)}</strong></div>) : <p className="seller-muted">There is no product order history for this period.</p>}</div></SellerPanel>
    </>}
  </div>;
}
