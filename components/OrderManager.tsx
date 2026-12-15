"use client";

import { useEffect, useState } from "react";
import { formatINR } from "@/lib/format";
import { IconArrowRight, IconCheck, IconClock, IconMessage, IconReceipt, IconSearch, IconShield } from "@/components/Icons";

type Order = { id: string; reference: string; status: string; totalPaise: number; fulfilmentType: string; customerName: string; customerPhone: string; customerEmail?: string | null; createdAt: string };
type Payment = { id: string; amount_paise: number; method: string; note: string | null; recorded_at: string };
type Detail = { order: any; items: any[]; events: any[]; payments: Payment[]; totalRecordedPaise: number };
const actions: Record<string, string[]> = { NEW: ["CONFIRMED", "CANCELLED"], CONFIRMED: ["PROCESSING", "CANCELLED"], PROCESSING: ["COMPLETED", "CANCELLED"] };

export default function OrderManager() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<Record<string, number> | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("upi");
  const [paymentNote, setPaymentNote] = useState("");
  const [paymentKey, setPaymentKey] = useState("");
  const [paymentSaving, setPaymentSaving] = useState(false);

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
  useEffect(() => { fetch("/api/analytics/", { credentials: "same-origin" }).then(async (response) => { const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error?.message ?? "Could not load funnel metrics"); setAnalytics(data.events ?? {}); }).catch((reason) => setAnalyticsError(reason instanceof Error ? reason.message : "Could not load funnel metrics")); }, []);

  async function openDetail(order: Order) {
    setMessage(null);
    const [orderResponse, paymentResponse] = await Promise.all([
      fetch(`/api/orders/${order.id}/`, { credentials: "same-origin" }),
      fetch(`/api/orders/${order.id}/payments/`, { credentials: "same-origin" }),
    ]);
    const data = await orderResponse.json().catch(() => ({}));
    const paymentData = await paymentResponse.json().catch(() => ({}));
    if (!orderResponse.ok) setMessage(data.error?.message ?? "Could not load order details");
    else setSelected({ ...data, payments: paymentResponse.ok ? paymentData.payments ?? [] : [], totalRecordedPaise: paymentResponse.ok ? paymentData.totalRecordedPaise ?? 0 : 0 });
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
  async function recordPayment(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !paymentAmount) return;
    const requestKey = paymentKey || `payment-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    setPaymentKey(requestKey);
    setPaymentSaving(true); setMessage(null);
    const response = await fetch(`/api/orders/${selected.order.id}/payments/`, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ amount: paymentAmount, method: paymentMethod, note: paymentNote, idempotencyKey: requestKey }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) setMessage(data.error?.message ?? "Could not record seller payment");
    else { setPaymentAmount(""); setPaymentNote(""); setPaymentKey(""); await openDetail({ id: selected.order.id } as Order); }
    setPaymentSaving(false);
  }
  return <div className="order-workspace"><div className="workspace-head"><div><span className="eyebrow"><IconReceipt /> Seller orders</span><h1 className="h-lg" style={{ marginTop: 14 }}>Order requests</h1><p className="lead">Review customer requests, confirm stock only when you are ready, and keep every transition in the event history.</p></div><div className="order-safe-note"><IconShield /> No payment is collected by this order flow.</div></div>{message && <div className="form-message error" role="alert">{message}</div>}{analytics ? <div className="order-funnel card"><div><strong>{(analytics.store_view ?? 0).toLocaleString("en-IN")}</strong><span>Store views</span></div><div><strong>{(analytics.product_view ?? 0).toLocaleString("en-IN")}</strong><span>Product views</span></div><div><strong>{(analytics.add_to_cart ?? 0).toLocaleString("en-IN")}</strong><span>Adds to cart</span></div><div><strong>{(analytics.checkout_started ?? 0).toLocaleString("en-IN")}</strong><span>Checkout starts</span></div><div><strong>{(analytics.order_created ?? 0).toLocaleString("en-IN")}</strong><span>Order requests</span></div></div> : <div className="order-summary-unavailable">{analyticsError ? `Funnel metrics unavailable: ${analyticsError}` : "Loading persisted funnel metrics…"}</div>}<div className="workspace-toolbar orders-toolbar"><label className="search-field"><IconSearch /><span className="sr-only">Search orders</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference, name or WhatsApp" /></label><div className="filter-tabs" role="tablist" aria-label="Filter orders">{["ALL", "NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"].map((status) => <button type="button" key={status} className={filter === status ? "active" : ""} onClick={() => setFilter(status)} aria-selected={filter === status}>{status === "ALL" ? "All" : status}</button>)}</div></div><div className="orders-layout"><div className="order-list">{loading ? <div className="workspace-empty">Loading orders…</div> : orders.length === 0 ? <div className="order-empty-state card"><IconClock /><h2 className="h-md">{search || filter !== "ALL" ? "No matching order requests" : "No orders yet"}</h2><p>{search || filter !== "ALL" ? "Try a different search or status filter." : "Customer order requests will appear here after a guest completes checkout."}</p></div> : orders.map((order) => <button className={`card order-row ${selected?.order.id === order.id ? "selected" : ""}`} key={order.id} type="button" onClick={() => openDetail(order)}><div><span className={`status status-${order.status.toLowerCase()}`}>{order.status}</span><h2>{order.reference}</h2><p>{order.customerName} · {new Date(order.createdAt).toLocaleString("en-IN")}</p></div><strong>{formatINR(order.totalPaise)}</strong><IconArrowRight /></button>)}</div>{selected && <aside className="card order-detail"><div className="order-detail-head"><div><span className={`status status-${selected.order.status.toLowerCase()}`}>{selected.order.status}</span><h2 className="h-md">{selected.order.public_reference}</h2></div><button className="text-button" type="button" onClick={() => setSelected(null)}>Close</button></div><dl className="account-list"><div><dt>Customer</dt><dd>{selected.order.customer_name_snapshot}<br />{selected.order.customer_phone_snapshot}{selected.order.customer_email_snapshot ? <><br />{selected.order.customer_email_snapshot}</> : null}</dd></div><div><dt>Fulfilment</dt><dd>{selected.order.fulfilment_type}</dd></div><div><dt>Total</dt><dd>{formatINR(selected.order.total_paise)}</dd></div></dl>{selected.order.customer_notes_snapshot && <div className="order-notes"><strong>Customer notes</strong><p>{selected.order.customer_notes_snapshot}</p></div>}{selected.order.delivery_address_snapshot && <div className="order-address"><strong>Delivery address</strong><p>{selected.order.delivery_address_snapshot.line1}<br />{selected.order.delivery_address_snapshot.line2 && <>{selected.order.delivery_address_snapshot.line2}<br /></>}{selected.order.delivery_address_snapshot.city}, {selected.order.delivery_address_snapshot.state} {selected.order.delivery_address_snapshot.postalCode}</p></div>}<div className="order-detail-items"><h3>Snapshot items</h3>{selected.items.map((item) => <div key={item.id}><span>{item.quantity} × {item.product_name_snapshot}{item.variant_sku_snapshot ? ` · ${item.variant_sku_snapshot}` : ""}</span><strong>{formatINR(item.line_total_paise)}</strong></div>)}{selected.order.discount_paise > 0 && <div className="order-discount-line"><span>Discount {selected.order.coupon_code_snapshot ? `(${selected.order.coupon_code_snapshot})` : ""}</span><strong>−{formatINR(selected.order.discount_paise)}</strong></div>}</div><section className="seller-payment-panel"><div className="section-heading"><span className="feat-icon"><IconReceipt /></span><div><h3>Seller-recorded payments</h3><p>Internal notes only. This is not a Razorpay receipt or proof the customer paid BEEVO.</p></div></div>{selected.payments.length > 0 ? <div className="seller-payment-list">{selected.payments.map((payment) => <div key={payment.id}><span>{formatINR(payment.amount_paise)} · {payment.method.replace("_", " ")}<small>{new Date(payment.recorded_at).toLocaleString("en-IN")}{payment.note ? ` · ${payment.note}` : ""}</small></span><strong>recorded</strong></div>)}<p className="note">Total recorded: {formatINR(selected.totalRecordedPaise)}. The order total remains {formatINR(selected.order.total_paise)}.</p></div> : <p className="note">No seller-reported payment has been recorded.</p>}<form className="seller-payment-form" onSubmit={recordPayment}><label>Amount in INR<input type="number" min="0.01" step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} placeholder="0.00" required /></label><label>Method<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></label><label className="full">Internal note <span className="optional">optional</span><input value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} maxLength={500} /></label><button className="btn btn-ghost" type="submit" disabled={paymentSaving}>{paymentSaving ? "Recording…" : "Record seller payment"}</button></form></section>{actions[selected.order.status]?.length ? <div className="order-actions">{actions[selected.order.status].map((status) => <button className={status === "CANCELLED" ? "btn btn-ghost" : "btn btn-dark"} type="button" key={status} onClick={() => transition(status)}>{status === "CONFIRMED" ? <IconCheck /> : status === "PROCESSING" ? <IconClock /> : status === "COMPLETED" ? <IconCheck /> : null}{status}</button>)}</div> : null}<div className="event-history"><h3>Event history</h3>{selected.events.map((event) => <div key={event.id}><span>{event.event_type}</span><time>{new Date(event.created_at).toLocaleString("en-IN")}</time></div>)}</div><p className="checkout-legal"><IconMessage /> WhatsApp opening is a customer handoff, not a confirmation event.</p></aside>}</div></div>;
}
