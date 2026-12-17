"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconArrowRight, IconChart, IconClock, IconPackage, IconReceipt, IconSearch, IconShield, IconUsers } from "@/components/Icons";
import { formatINR } from "@/lib/format";
import OrderDetailView from "@/components/OrderDetailView";
import { EmptyState, ErrorState, LoadingState, PageHeader, StatusBadge } from "@/components/dashboard/DashboardPrimitives";

type Order = { id: string; reference: string; status: string; totalPaise: number; subtotalPaise: number; discountPaise: number; fulfilmentType: string; customerName: string; customerPhone: string; customerEmail?: string | null; createdAt: string; updatedAt: string };
type Analytics = { events?: Record<string, number> };
const filters = ["ALL", "NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"];

export default function OrderManager() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<Record<string, number> | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const pageSize = 25;

  const openDetail = useCallback((id: string) => {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelectedId(id);
  }, []);
  const closeDetail = useCallback(() => setSelectedId(null), []);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (filter !== "ALL") query.set("status", filter);
      if (search.trim()) query.set("search", search.trim());
      const response = await fetch(`/api/orders/?${query.toString()}`, { credentials: "same-origin", cache: "no-store" });
      const data = await response.json().catch(() => ({})) as { error?: { message?: string }; orders?: Order[]; total?: number };
      if (!response.ok) throw new Error(data.error?.message ?? "Could not load orders.");
      setOrders(data.orders ?? []);
      setTotal(data.total ?? 0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load orders.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [filter, search, page]);
  useEffect(() => { setPage(1); }, [filter, search]);
  useEffect(() => {
    if (!selectedId) {
      previousFocus.current?.focus();
      previousFocus.current = null;
    }
  }, [selectedId]);
  useEffect(() => {
    fetch("/api/analytics/?days=30", { credentials: "same-origin", cache: "no-store" }).then(async (response) => {
      const data = await response.json().catch(() => ({})) as Analytics;
      if (response.ok) setAnalytics(data.events ?? {});
    }).catch(() => undefined);
  }, []);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total ? (page - 1) * pageSize + 1 : 0;
  const last = Math.min(page * pageSize, total);

  return <div className="dashboard-workspace orders-workspace">
    <PageHeader eyebrow="Seller workspace" title="Orders" description="Process customer requests, move them through the valid fulfilment steps and keep seller-recorded payments separate from BEEVO subscription payments." icon={IconReceipt} actions={<div className="dashboard-page-actions-stack"><button className="btn btn-ghost" type="button" disabled={loading} onClick={() => void load()}>{loading ? "Refreshing…" : "Refresh"}</button><div className="dashboard-header-note"><IconShield /> BEEVO does not collect customer order payments</div></div>} />
    {analytics && <div className="dashboard-order-funnel card"><div><IconUsers /><strong>{(analytics.store_view ?? 0).toLocaleString("en-IN")}</strong><span>Store visits</span></div><div><IconPackage /><strong>{(analytics.product_view ?? 0).toLocaleString("en-IN")}</strong><span>Product views</span></div><div><IconChart /><strong>{(analytics.add_to_cart ?? 0).toLocaleString("en-IN")}</strong><span>Cart additions</span></div><div><IconClock /><strong>{(analytics.checkout_started ?? 0).toLocaleString("en-IN")}</strong><span>Checkout starts</span></div><div><IconReceipt /><strong>{(analytics.order_created ?? 0).toLocaleString("en-IN")}</strong><span>Order requests</span></div></div>}
    <div className="dashboard-toolbar"><label className="dashboard-search"><IconSearch /><span className="sr-only">Search orders</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference, customer or WhatsApp" /></label><div className="dashboard-filter-tabs" role="tablist" aria-label="Order status filters">{filters.map((value) => <button key={value} type="button" className={filter === value ? "active" : ""} aria-selected={filter === value} onClick={() => setFilter(value)}>{value === "ALL" ? "All" : value.charAt(0) + value.slice(1).toLowerCase()}</button>)}</div></div>
    {error && <ErrorState message={error} onRetry={() => void load()} />}
    <div className={`dashboard-orders-layout ${selectedId ? "has-detail" : ""}`}>
      <section className="dashboard-table-card card" aria-label="Order requests">
        <div className="dashboard-table-head"><div><span className="dashboard-eyebrow">Customer activity</span><h2>Order requests</h2></div><span className="dashboard-table-count">{total.toLocaleString("en-IN")} total</span></div>
        {loading ? <LoadingState label="Loading orders" /> : orders.length === 0 ? <EmptyState icon={IconReceipt} title={total || search || filter !== "ALL" ? "No matching order requests" : "No order requests yet"} detail={total || search || filter !== "ALL" ? "Clear the search or choose All to see more requests." : "Customer requests will appear here after a guest completes checkout."} action={!total && !search && filter === "ALL" ? <Link className="btn btn-dark" href="/dashboard/store/">Open store settings <IconArrowRight /></Link> : undefined} /> : <div className="dashboard-table-scroll"><table className="dashboard-table"><thead><tr><th>Reference</th><th>Customer</th><th>Created</th><th>Fulfilment</th><th>Value</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{orders.map((order) => <tr key={order.id} className={selectedId === order.id ? "is-selected" : ""}><td><button type="button" className="dashboard-row-link" onClick={() => openDetail(order.id)}>{order.reference}</button></td><td><strong>{order.customerName}</strong><small>{order.customerPhone}</small></td><td><time dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}</time></td><td>{order.fulfilmentType}</td><td><strong>{formatINR(order.totalPaise)}</strong><small>{order.discountPaise ? `−${formatINR(order.discountPaise)} discount` : "No discount"}</small></td><td><StatusBadge status={order.status} /></td><td><button type="button" className="dashboard-icon-action" onClick={() => openDetail(order.id)} aria-label={`View ${order.reference}`}><IconArrowRight /></button></td></tr>)}</tbody></table></div>}
        {!loading && orders.length > 0 && <div className="dashboard-pagination"><span>{first}–{last} of {total}</span><div><button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button><strong>Page {page} of {pageCount}</strong><button type="button" className="btn btn-ghost btn-sm" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>}
      </section>
      {selectedId && <><button type="button" className="dashboard-drawer-backdrop" onClick={closeDetail} aria-label="Close order details" /><OrderDetailView orderId={selectedId} onClose={closeDetail} onChanged={() => void load()} /></>}
    </div>
  </div>;
}
