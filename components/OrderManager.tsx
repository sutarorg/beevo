"use client";

import { useEffect, useState } from "react";
import { formatINR } from "@/lib/format";
import { IconArrowRight, IconCheck, IconClock, IconMessage, IconReceipt, IconSearch, IconShield } from "@/components/Icons";

type Order = { id: string; reference: string; status: string; totalPaise: number; fulfilmentType: string; customerName: string; customerPhone: string; customerEmail?: string | null; createdAt: string };
type Detail = { order: any; items: any[]; events: any[] };
const actions: Record<string, string[]> = { NEW: ["CONFIRMED", "CANCELLED"], CONFIRMED: ["PROCESSING", "CANCELLED"], PROCESSING: ["COMPLETED", "CANCELLED"] };

export default function OrderManager() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<Record<string, number>>({});

  async function load() {
    setLoading(true);
    try {
      const response = await fetch(`/api/orders/?status=${filter === "ALL" ? "" : filter}&search=${encodeURIComponent(search)}`, { credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message ?? "Could not load orders");
      setOrders(data.orders ?? []);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load orders"); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [filter]);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 250); return () => window.clearTimeout(timer); }, [search]);
  useEffect(() => { fetch("/api/analytics/", { credentials: "same-origin" }).then((response) => response.json()).then((data) => setAnalytics(data.events ?? {})).catch(() => undefined); }, []);

  async function openDetail(order: Order) {
    setMessage(null);
    const response = await fetch(`/api/orders/${order.id}/`, { credentials: "same-origin" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setMessage(data.error?.message ?? "Could not load order details"); else setSelected(data);
  }
  async function transition(status: string) {
    if (!selected) return;
    setMessage(null);
    const response = await fetch(`/api/orders/${selected.order.id}/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ status }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(data.error?.message ?? "Could not update order"); return; }
    await openDetail({ id: selected.order.id } as Order);
    await load();
  }
  return <div className="order-workspace"><div className="workspace-head"><div><span className="eyebrow"><IconReceipt /> Seller orders</span><h1 className="h-lg" style={{ marginTop: 14 }}>Order requests</h1><p className="lead">Review customer requests, confirm stock only when you are ready, and keep every transition in the event history.</p></div><div className="order-safe-note"><IconShield /> No payment is collected by this order flow.</div></div>{message && <div className="form-message error" role="alert">{message}</div>}<div className="order-funnel card"><div><strong>{analytics.store_view ?? 0}</strong><span>Store views</span></div><div><strong>{analytics.product_view ?? 0}</strong><span>Product views</span></div><div><strong>{analytics.add_to_cart ?? 0}</strong><span>Adds to cart</span></div><div><strong>{analytics.checkout_started ?? 0}</strong><span>Checkout starts</span></div><div><strong>{analytics.order_created ?? 0}</strong><span>Order requests</span></div></div><div className="workspace-toolbar"><label className="search-field"><IconSearch /><span className="sr-only">Search orders</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference, name or WhatsApp" /></label><div className="filter-tabs">{["ALL", "NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"].map((status) => <button type="button" key={status} className={filter === status ? "active" : ""} onClick={() => setFilter(status)}>{status === "ALL" ? "All" : status}</button>)}</div></div><div className="orders-layout"><div className="order-list">{loading ? <div className="workspace-empty">Loading orders…</div> : orders.length === 0 ? <div className="workspace-empty card"><IconClock /><h2 className="h-md">No orders yet.</h2><p>Customer order requests will appear here after a guest completes checkout.</p></div> : orders.map((order) => <button className={`card order-row ${selected?.order.id === order.id ? "selected" : ""}`} key={order.id} type="button" onClick={() => openDetail(order)}><div><span className={`status status-${order.status.toLowerCase()}`}>{order.status}</span><h2>{order.reference}</h2><p>{order.customerName} · {new Date(order.createdAt).toLocaleString("en-IN")}</p></div><strong>{formatINR(order.totalPaise)}</strong><IconArrowRight /></button>)}</div>{selected && <aside className="card order-detail"><div className="order-detail-head"><div><span className={`status status-${selected.order.status.toLowerCase()}`}>{selected.order.status}</span><h2 className="h-md">{selected.order.public_reference}</h2></div><button className="text-button" type="button" onClick={() => setSelected(null)}>Close</button></div><dl className="account-list"><div><dt>Customer</dt><dd>{selected.order.customer_name_snapshot}<br />{selected.order.customer_phone_snapshot}{selected.order.customer_email_snapshot ? <><br />{selected.order.customer_email_snapshot}</> : null}</dd></div><div><dt>Fulfilment</dt><dd>{selected.order.fulfilment_type}</dd></div><div><dt>Total</dt><dd>{formatINR(selected.order.total_paise)}</dd></div></dl>{selected.order.customer_notes_snapshot && <div className="order-notes"><strong>Customer notes</strong><p>{selected.order.customer_notes_snapshot}</p></div>}{selected.order.delivery_address_snapshot && <div className="order-address"><strong>Delivery address</strong><p>{selected.order.delivery_address_snapshot.line1}<br />{selected.order.delivery_address_snapshot.line2 && <>{selected.order.delivery_address_snapshot.line2}<br /></>}{selected.order.delivery_address_snapshot.city}, {selected.order.delivery_address_snapshot.state} {selected.order.delivery_address_snapshot.postalCode}</p></div>}<div className="order-detail-items"><h3>Snapshot items</h3>{selected.items.map((item) => <div key={item.id}><span>{item.quantity} × {item.product_name_snapshot}{item.variant_sku_snapshot ? ` · ${item.variant_sku_snapshot}` : ""}</span><strong>{formatINR(item.line_total_paise)}</strong></div>)}</div>{actions[selected.order.status]?.length ? <div className="order-actions">{actions[selected.order.status].map((status) => <button className={status === "CANCELLED" ? "btn btn-ghost" : "btn btn-dark"} type="button" key={status} onClick={() => transition(status)}>{status === "CONFIRMED" ? <IconCheck /> : status === "PROCESSING" ? <IconClock /> : status === "COMPLETED" ? <IconCheck /> : null}{status}</button>)}</div> : null}<div className="event-history"><h3>Event history</h3>{selected.events.map((event) => <div key={event.id}><span>{event.event_type}</span><time>{new Date(event.created_at).toLocaleString("en-IN")}</time></div>)}</div><p className="checkout-legal"><IconMessage /> WhatsApp opening is a customer handoff, not a confirmation event.</p></aside>}</div></div>;
}
