"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatINR } from "@/lib/format";
import { IconArrowLeft, IconArrowUpRight, IconCheck, IconClock, IconMessage, IconReceipt, IconShield, IconX } from "@/components/Icons";
import { ErrorState, LoadingState, StatusBadge, SuccessState } from "@/components/dashboard/DashboardPrimitives";

export type SellerOrderDetail = {
  id: string;
  public_reference: string;
  status: "NEW" | "CONFIRMED" | "PROCESSING" | "COMPLETED" | "CANCELLED" | string;
  total_paise: number;
  subtotal_paise: number;
  discount_paise?: number | null;
  coupon_code_snapshot?: string | null;
  fulfilment_type: string;
  currency?: string;
  customer_name_snapshot: string;
  customer_phone_snapshot: string;
  customer_email_snapshot: string | null;
  customer_notes_snapshot: string | null;
  delivery_address_snapshot: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  confirmed_at?: string | null;
};

type OrderItem = {
  id: string;
  quantity: number;
  unit_price_paise: number;
  line_total_paise: number;
  product_name_snapshot: string;
  product_slug_snapshot?: string | null;
  product_type_snapshot?: string | null;
  variant_sku_snapshot?: string | null;
  option_values_snapshot?: unknown;
  custom_inputs_snapshot?: unknown;
};
type OrderEvent = { id: string; event_type: string; payload?: Record<string, unknown> | null; actor_id?: string | null; created_at: string };
type Payment = { id: string; amount_paise: number; method: string; note: string | null; recorded_at: string };
type DetailPayload = { order: SellerOrderDetail; items: OrderItem[]; events: OrderEvent[]; payments: Payment[]; totalRecordedPaise: number };

type Props = { orderId: string; onClose?: () => void; onChanged?: () => void; fullPage?: boolean };
const transitions: Record<string, Array<"CONFIRMED" | "PROCESSING" | "COMPLETED" | "CANCELLED">> = { NEW: ["CONFIRMED", "CANCELLED"], CONFIRMED: ["PROCESSING", "CANCELLED"], PROCESSING: ["COMPLETED", "CANCELLED"] };

function localDate(value: string) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
}
function snapshotText(value: unknown) {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((item) => typeof item === "string" ? item : JSON.stringify(item)).join(" · ");
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).map(([key, item]) => `${key}: ${String(item)}`).join(" · ");
  return String(value);
}
function addressLines(address: Record<string, unknown> | null) {
  if (!address) return [];
  return [address.line1, address.line2, [address.city, address.state, address.postalCode].filter(Boolean).join(", ")].filter((line): line is string => typeof line === "string" && Boolean(line.trim()));
}

export default function OrderDetailView({ orderId, onClose, onChanged, fullPage = false }: Props) {
  const [payload, setPayload] = useState<DetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("upi");
  const [paymentNote, setPaymentNote] = useState("");
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [transitioning, setTransitioning] = useState<string | null>(null);
  const detailRef = useRef<HTMLElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [orderResponse, paymentResponse] = await Promise.all([
        fetch(`/api/orders/${encodeURIComponent(orderId)}/`, { credentials: "same-origin", cache: "no-store", signal }),
        fetch(`/api/orders/${encodeURIComponent(orderId)}/payments/`, { credentials: "same-origin", cache: "no-store", signal }),
      ]);
      const orderData = await orderResponse.json().catch(() => ({})) as { error?: { message?: string }; order?: SellerOrderDetail; items?: OrderItem[]; events?: OrderEvent[] };
      const paymentData = await paymentResponse.json().catch(() => ({})) as { payments?: Payment[]; totalRecordedPaise?: number; error?: { message?: string } };
      if (!orderResponse.ok || !orderData.order) throw new Error(orderData.error?.message ?? "We could not load that order.");
      setPayload({ order: orderData.order, items: orderData.items ?? [], events: orderData.events ?? [], payments: paymentResponse.ok ? paymentData.payments ?? [] : [], totalRecordedPaise: paymentResponse.ok ? paymentData.totalRecordedPaise ?? 0 : 0 });
      if (!paymentResponse.ok && paymentData.error?.message) setActionError(paymentData.error.message);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      setError(reason instanceof Error ? reason.message : "We could not load that order.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    if (!onClose) return;
    const dialog = detailRef.current;
    if (!dialog) return;
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])"));
    const firstFocusable = focusable()[0];
    firstFocusable?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const currentFocusable = focusable();
      if (!currentFocusable.length) return;
      const first = currentFocusable[0];
      const last = currentFocusable[currentFocusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, Boolean(payload)]);

  async function changeStatus(status: string) {
    if (!payload || transitioning) return;
    if (status === "CANCELLED" && !window.confirm("Cancel this order request? Inventory will not be confirmed by this action.")) return;
    setTransitioning(status);
    setActionError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(payload.order.id)}/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ status }) });
      const data = await response.json().catch(() => ({})) as { error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? "We could not update this order.");
      await load();
      setSuccess(`Order moved to ${status.toLowerCase()}.`);
      onChanged?.();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "We could not update this order.");
    } finally {
      setTransitioning(null);
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payload || paymentSaving) return;
    setPaymentSaving(true);
    setActionError(null);
    setSuccess(null);
    const idempotencyKey = `payment-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(payload.order.id)}/payments/`, { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey }, credentials: "same-origin", body: JSON.stringify({ amount: paymentAmount, method: paymentMethod, note: paymentNote, idempotencyKey }) });
      const data = await response.json().catch(() => ({})) as { error?: { message?: string } };
      if (!response.ok) throw new Error(data.error?.message ?? "We could not record that payment.");
      setPaymentAmount("");
      setPaymentNote("");
      await load();
      setSuccess("Seller-recorded payment saved.");
      onChanged?.();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "We could not record that payment.");
    } finally {
      setPaymentSaving(false);
    }
  }

  const order = payload?.order;
  const orderActions = useMemo(() => order ? transitions[order.status] ?? [] : [], [order]);
  const detail = <>
      <div className="dashboard-detail-header">
      <div className="dashboard-detail-header-copy">{onClose ? <button type="button" className="dashboard-back-button" onClick={onClose}><IconArrowLeft /> Back to orders</button> : <Link className="dashboard-back-button" href="/dashboard/orders/"><IconArrowLeft /> Back to orders</Link>}<div className="dashboard-detail-title-row"><div><StatusBadge status={order?.status ?? "loading"} /><h1>{order?.public_reference ?? "Order details"}</h1></div>{onClose && <button type="button" className="dashboard-icon-close" onClick={onClose} aria-label="Close order details"><IconX /></button>}</div>{order && <p className="dashboard-detail-muted">Created {localDate(order.created_at)} · {order.fulfilment_type === "digital" ? "Digital fulfilment" : order.fulfilment_type === "hybrid" ? "Physical and digital fulfilment" : "Physical fulfilment"}</p>}{onClose && <Link className="dashboard-open-detail-link" href={`/dashboard/orders/${encodeURIComponent(order?.id ?? orderId)}/`}><IconArrowUpRight /> Open full page</Link>}</div>
      {orderActions.length > 0 && <div className="dashboard-detail-actions">{orderActions.map((status) => <button key={status} type="button" className={status === "CANCELLED" ? "btn btn-ghost" : "btn btn-dark"} disabled={Boolean(transitioning)} onClick={() => void changeStatus(status)}>{transitioning === status ? "Saving…" : status === "CONFIRMED" ? <><IconCheck /> Confirm order</> : status === "PROCESSING" ? <><IconClock /> Mark processing</> : status === "COMPLETED" ? <><IconCheck /> Mark completed</> : "Cancel order"}</button>)}</div>}
    </div>
    {actionError && <div className="dashboard-error" role="alert"><IconShield /><span>{actionError}</span></div>}
    {success && <SuccessState message={success} />}
    {order && payload && <div className="dashboard-detail-grid">
      <div className="dashboard-detail-main">
        <section className="card dashboard-detail-card"><div className="dashboard-section-heading"><div><span className="dashboard-eyebrow">Customer request</span><h2>Customer and fulfilment</h2></div><IconMessage /></div><dl className="dashboard-detail-dl"><div><dt>Name</dt><dd>{order.customer_name_snapshot}</dd></div><div><dt>WhatsApp</dt><dd>{order.customer_phone_snapshot}</dd></div>{order.customer_email_snapshot && <div><dt>Email</dt><dd>{order.customer_email_snapshot}</dd></div>}<div><dt>Fulfilment</dt><dd>{order.fulfilment_type}</dd></div><div><dt>Requested</dt><dd>{localDate(order.created_at)}</dd></div></dl>{addressLines(order.delivery_address_snapshot).length > 0 && <div className="dashboard-note-block"><strong>Delivery address</strong>{addressLines(order.delivery_address_snapshot).map((line) => <span key={line}>{line}</span>)}</div>}{order.customer_notes_snapshot && <div className="dashboard-note-block"><strong>Customer notes</strong><p>{order.customer_notes_snapshot}</p></div>}</section>
        <section className="card dashboard-detail-card"><div className="dashboard-section-heading"><div><span className="dashboard-eyebrow">Historical order snapshot</span><h2>Items and totals</h2></div><IconReceipt /></div><div className="dashboard-snapshot-items">{payload.items.map((item) => <div className="dashboard-snapshot-item" key={item.id}><div><strong>{item.quantity} × {item.product_name_snapshot}</strong>{item.variant_sku_snapshot && <small>SKU {item.variant_sku_snapshot}</small>}{snapshotText(item.option_values_snapshot) && <small>{snapshotText(item.option_values_snapshot)}</small>}{snapshotText(item.custom_inputs_snapshot) && <small>Customer input: {snapshotText(item.custom_inputs_snapshot)}</small>}</div><span><small>{formatINR(item.unit_price_paise)} each</small><strong>{formatINR(item.line_total_paise)}</strong></span></div>)}<div className="dashboard-total-row"><span>Subtotal</span><strong>{formatINR(order.subtotal_paise)}</strong></div>{Number(order.discount_paise ?? 0) > 0 && <div className="dashboard-total-row dashboard-discount"><span>Discount {order.coupon_code_snapshot ? `(${order.coupon_code_snapshot})` : ""}</span><strong>−{formatINR(Number(order.discount_paise))}</strong></div>}<div className="dashboard-total-row is-total"><span>Total request value</span><strong>{formatINR(order.total_paise)}</strong></div></div><p className="dashboard-helper">Items and prices above are immutable snapshots from the customer request. Editing the product later will not change this order.</p></section>
        <section className="card dashboard-detail-card"><div className="dashboard-section-heading"><div><span className="dashboard-eyebrow">Seller-recorded payments</span><h2>Payment ledger</h2></div><IconShield /></div><p className="dashboard-helper">Record what the seller reports receiving from the customer. BEEVO does not collect or verify these customer payments.</p>{payload.payments.length ? <div className="dashboard-payment-list">{payload.payments.map((payment) => <div key={payment.id}><span><strong>{formatINR(payment.amount_paise)} · {payment.method.replaceAll("_", " ")}</strong><small>{localDate(payment.recorded_at)}{payment.note ? ` · ${payment.note}` : ""}</small></span><StatusBadge status="recorded" label="Recorded" /></div>)}<div className="dashboard-total-row"><span>Total recorded</span><strong>{formatINR(payload.totalRecordedPaise)}</strong></div></div> : <p className="dashboard-muted-block">No seller-reported payment records for this request.</p>}<form className="dashboard-payment-form" onSubmit={recordPayment}><label>Amount in INR<input required type="number" min="0.01" step="0.01" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} placeholder="0.00" /></label><label>Method<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></label><label className="full">Note <span className="dashboard-optional">optional</span><input value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} maxLength={500} placeholder="Internal note" /></label><button type="submit" className="btn btn-ghost" disabled={paymentSaving}>{paymentSaving ? "Recording…" : "Record payment"}</button></form></section>
      </div>
      <aside className="dashboard-detail-side"><section className="card dashboard-detail-card"><div className="dashboard-section-heading"><div><span className="dashboard-eyebrow">Event history</span><h2>Timeline</h2></div><IconClock /></div><div className="dashboard-timeline">{payload.events.length ? payload.events.map((event) => <div key={event.id}><i aria-hidden="true" /><span><strong>{event.event_type.replaceAll("_", " ")}</strong><small>{localDate(event.created_at)}</small></span></div>) : <p className="dashboard-muted-block">No event history is available.</p>}</div></section><section className="card dashboard-detail-card dashboard-truth-card"><IconShield /><strong>Keep the payment boundary clear</strong><p>Order requests and seller-recorded payments belong to your customer workflow. Razorpay is only for BEEVO subscriptions.</p><span><IconMessage /> WhatsApp opening is a handoff, not proof of a sent or delivered message.</span></section></aside>
    </div>}
  </>;
  if (loading && !payload) return fullPage ? <div className="dashboard-detail-page"><LoadingState label="Loading order" /></div> : <aside ref={detailRef} className="dashboard-detail-drawer" role="dialog" aria-modal="true" aria-label="Order details"><LoadingState label="Loading order" /></aside>;
  if (error && !payload) return fullPage ? <div className="dashboard-detail-page"><ErrorState message={error} onRetry={() => void load()} /></div> : <aside ref={detailRef} className="dashboard-detail-drawer" role="dialog" aria-modal="true" aria-label="Order details"><ErrorState message={error} onRetry={() => void load()} /></aside>;
  return fullPage ? <main className="dashboard-detail-page">{detail}</main> : <aside ref={detailRef} className="dashboard-detail-drawer" role="dialog" aria-modal="true" aria-label="Order details">{detail}</aside>;
}
