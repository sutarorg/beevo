"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { IconArrowRight, IconCheck, IconMessage, IconReceipt } from "@/components/Icons";
import { dateTime, money, responseError, sellerFetch, type OrderDetail, type OrderSummary, statusLabel } from "@/lib/seller-api";
import { Field, SellerButton, SellerError, SellerFormActions, SellerLoading, SellerNotice, SellerPageHeader, SellerPagination, SellerPanel, SellerProtectedNote, SellerSearch, SellerStatus, SellerTable } from "./SellerUI";

const statuses = ["", "NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"];

type OrderList = { orders: OrderSummary[]; page: number; pageSize: number; total: number };
type Payment = { id: string; amount_paise: number; method: string; note: string | null; recorded_at: string; recorded_by: string | null; idempotency_key?: string | null };
type PaymentResponse = { payments: Payment[]; totalRecordedPaise: number };
type DetailResponse = { order: OrderDetail; items: Array<{ id: string; quantity: number; unit_price_paise: number; line_total_paise: number; product_name_snapshot: string; product_slug_snapshot?: string | null; variant_sku_snapshot?: string | null; option_values_snapshot?: unknown; custom_inputs_snapshot?: unknown }>; events: Array<{ id: string; event_type: string; payload: Record<string, unknown>; created_at: string }> };

export function SellerOrders() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OrderList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350); return () => window.clearTimeout(timer); }, [search]);
  const load = useCallback(() => {
    setLoading(true); setError(null);
    const params = new URLSearchParams({ page: String(page), pageSize: "25" });
    if (status) params.set("status", status);
    if (query) params.set("search", query);
    sellerFetch<OrderList>(`/api/orders/?${params}`).then(setData).catch((reason) => setError(responseError(reason))).finally(() => setLoading(false));
  }, [page, query, status]);
  useEffect(() => { load(); }, [load]);
  return <div className="seller-content"><SellerPageHeader eyebrow="Commerce" title="Orders" description="Review customer order requests, move them through the permitted lifecycle and record payments you receive directly." actions={<SellerButton href="/dashboard/analytics/" variant="quiet">View reporting <IconArrowRight /></SellerButton>} />
    {error && <SellerError message={error} retry={load} />}
    <SellerPanel className="seller-panel-table"><div className="seller-table-toolbar"><SellerSearch value={search} onChange={setSearch} placeholder="Search reference, name or phone" /><label className="seller-select-label">Status<select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>{statuses.map((value) => <option key={value} value={value}>{value ? statusLabel(value) : "All statuses"}</option>)}</select></label></div>
      {loading && !data ? <SellerLoading rows={7} /> : data?.orders.length ? <><SellerTable><thead><tr><th>Order</th><th>Customer</th><th>Value</th><th>Fulfilment</th><th>Status</th><th /></tr></thead><tbody>{data.orders.map((order) => <tr key={order.id}><td><Link className="seller-table-link" href={`/dashboard/orders/${order.id}/`}>{order.reference}</Link><small>{dateTime(order.createdAt)}</small></td><td><strong>{order.customerName}</strong><small>{order.customerPhone}</small></td><td><strong>{money(order.totalPaise)}</strong>{order.discountPaise > 0 && <small>{money(order.discountPaise)} discount</small>}</td><td>{order.fulfilmentType}</td><td><SellerStatus value={order.status} /></td><td><Link className="seller-icon-link" href={`/dashboard/orders/${order.id}/`} aria-label={`Open ${order.reference}`}><IconArrowRight /></Link></td></tr>)}</tbody></SellerTable><SellerPagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} /></> : <SellerEmptyOrders search={query} />}
    </SellerPanel>
  </div>;
}

function SellerEmptyOrders({ search }: { search: string }) {
  return <div className="seller-empty"><IconReceipt /><h2>{search ? "No matching orders" : "No order requests yet"}</h2><p>{search ? "Try a different reference, customer name or phone number." : "Customer order requests will appear here after they submit the public checkout."}</p></div>;
}

export function SellerOrderDetail({ orderId }: { orderId: string }) {
  const [data, setData] = useState<DetailResponse | null>(null);
  const [payments, setPayments] = useState<PaymentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [detail, ledger] = await Promise.all([sellerFetch<DetailResponse>(`/api/orders/${encodeURIComponent(orderId)}/`), sellerFetch<PaymentResponse>(`/api/orders/${encodeURIComponent(orderId)}/payments/`)]);
      setData(detail); setPayments(ledger); setStatus(detail.order.status);
    } catch (reason) { setError(responseError(reason)); } finally { setLoading(false); }
  }, [orderId]);
  useEffect(() => { load(); }, [load]);
  async function transition() {
    if (!data || !status || status === data.order.status) return;
    setBusy(true); setError(null);
    try { await sellerFetch(`/api/orders/${encodeURIComponent(orderId)}/`, { method: "PATCH", body: JSON.stringify({ status }) }); await load(); }
    catch (reason) { setError(responseError(reason)); setStatus(data.order.status); } finally { setBusy(false); }
  }
  if (loading && !data) return <div className="seller-content"><SellerLoading rows={8} /></div>;
  if (error && !data) return <div className="seller-content"><SellerPageHeader title="Order details" backHref="/dashboard/orders/" /><SellerError message={error} retry={load} /></div>;
  if (!data) return null;
  const { order } = data;
  const address = order.delivery_address_snapshot;
  return <div className="seller-content"><SellerPageHeader eyebrow={order.public_reference} title="Order details" description={`${order.customer_name_snapshot} · submitted ${dateTime(order.created_at)}`} backHref="/dashboard/orders/" actions={<SellerButton href={`/dashboard/orders/${orderId}/edit/`} variant="quiet">Edit status <IconArrowRight /></SellerButton>} />
    {error && <SellerError message={error} retry={load} />}
    <div className="seller-detail-grid"><div className="seller-detail-main">
      <SellerPanel title="Order summary" description="The totals below are server snapshots from the customer request."><div className="seller-order-summary"><div><span>Order value</span><strong>{money(order.total_paise)}</strong></div><div><span>Subtotal</span><strong>{money(order.subtotal_paise)}</strong></div>{Number(order.discount_paise ?? 0) > 0 && <div><span>Discount {order.coupon_code_snapshot ? `(${order.coupon_code_snapshot})` : ""}</span><strong>−{money(order.discount_paise)}</strong></div>}<div><span>Fulfilment</span><strong>{order.fulfilment_type}</strong></div></div><div className="seller-status-editor"><label className="seller-select-label">Status<select value={status} onChange={(event) => setStatus(event.target.value)}>{["NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"].map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></label><SellerButton variant="lime" onClick={transition} disabled={busy || status === order.status}>{busy ? "Updating…" : "Save status"}</SellerButton></div><SellerProtectedNote>Confirming an order can decrement tracked variant inventory. Cancelling a confirmed or processing order can restore it through the server RPC.</SellerProtectedNote></SellerPanel>
      <SellerPanel title="Items" description="Names and prices are immutable order snapshots."><SellerTable minWidth={620}><thead><tr><th>Item</th><th>Quantity</th><th>Unit price</th><th>Line total</th></tr></thead><tbody>{data.items.map((item) => <tr key={item.id}><td><strong>{item.product_name_snapshot}</strong><small>{item.variant_sku_snapshot ?? "No SKU snapshot"}</small></td><td>{item.quantity}</td><td>{money(item.unit_price_paise)}</td><td><strong>{money(item.line_total_paise)}</strong></td></tr>)}</tbody></SellerTable></SellerPanel>
      <SellerPaymentLedger orderId={orderId} orderTotal={order.total_paise} payments={payments} onChange={setPayments} error={paymentError} setError={setPaymentError} />
      <SellerPanel title="Timeline"><div className="seller-timeline">{data.events.length ? data.events.map((event) => <div key={event.id}><span className="seller-timeline-dot" /><span><strong>{event.event_type.replaceAll("_", " ")}</strong><small>{dateTime(event.created_at)}</small></span></div>) : <p className="seller-muted">No timeline events were recorded.</p>}</div></SellerPanel>
    </div><aside className="seller-detail-aside"><SellerPanel title="Customer"><div className="seller-customer-card"><strong>{order.customer_name_snapshot}</strong><a href={`tel:${order.customer_phone_snapshot}`}>{order.customer_phone_snapshot}</a>{order.customer_email_snapshot && <a href={`mailto:${order.customer_email_snapshot}`}>{order.customer_email_snapshot}</a>}</div>{order.customer_notes_snapshot && <div className="seller-callout"><span>Customer note</span><p>{order.customer_notes_snapshot}</p></div>}<a className="seller-button seller-button-dark seller-full-button" href={`https://wa.me/${order.customer_phone_snapshot.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"><IconMessage /> Open WhatsApp handoff</a><SellerProtectedNote>Opening WhatsApp is only a handoff. It does not prove sent, delivered or read.</SellerProtectedNote></SellerPanel><SellerPanel title="Delivery"><div className="seller-address-card">{address ? Object.entries(address).filter(([, value]) => value).map(([key, value]) => <div key={key}><span>{key.replace(/([A-Z])/g, " $1")}</span><strong>{String(value)}</strong></div>) : <p className="seller-muted">No physical delivery address was captured for this request.</p>}</div></SellerPanel></aside></div>
  </div>;
}

function SellerPaymentLedger({ orderId, orderTotal, payments, onChange, error, setError }: { orderId: string; orderTotal: number; payments: PaymentResponse | null; onChange: (value: PaymentResponse) => void; error: string | null; setError: (value: string | null) => void }) {
  const [amount, setAmount] = useState(""); const [method, setMethod] = useState("upi"); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); setError(null); try { const result = await sellerFetch<{ payment: Payment }>(`/api/orders/${encodeURIComponent(orderId)}/payments/`, { method: "POST", body: JSON.stringify({ amount, method, note: note.trim() || undefined, idempotencyKey: `seller-${crypto.randomUUID()}` }) }); const current = payments ?? { payments: [], totalRecordedPaise: 0 }; onChange({ payments: [result.payment, ...current.payments], totalRecordedPaise: current.totalRecordedPaise + result.payment.amount_paise }); setAmount(""); setNote(""); } catch (reason) { setError(responseError(reason)); } finally { setBusy(false); } }
  return <SellerPanel title="Seller-recorded payments" description="Record customer payments received by you through cash, UPI or bank transfer. BEEVO does not collect this money."><div className="seller-ledger-total"><div><span>Recorded</span><strong>{payments ? money(payments.totalRecordedPaise) : "—"}</strong></div><div><span>Order value</span><strong>{money(orderTotal)}</strong></div><div><span>Balance</span><strong>{payments ? money(Math.max(orderTotal - payments.totalRecordedPaise, 0)) : "—"}</strong></div></div>{error && <SellerNotice kind="error">{error}</SellerNotice>}<form className="seller-inline-form" onSubmit={submit}><Field label="Amount"><input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="₹0.00" required /></Field><Field label="Method"><select value={method} onChange={(event) => setMethod(event.target.value)}><option value="upi">UPI</option><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="other">Other</option></select></Field><Field label="Note"><input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder="Optional reference" /></Field><SellerButton type="submit" variant="lime" disabled={busy}>{busy ? "Recording…" : <><IconCheck /> Record payment</>}</SellerButton></form>{payments?.payments.length ? <SellerTable minWidth={560}><thead><tr><th>Recorded</th><th>Method</th><th>Note</th><th>Amount</th></tr></thead><tbody>{payments.payments.map((payment) => <tr key={payment.id}><td>{dateTime(payment.recorded_at)}</td><td>{payment.method.replaceAll("_", " ")}</td><td>{payment.note ?? "—"}</td><td><strong>{money(payment.amount_paise)}</strong></td></tr>)}</tbody></SellerTable> : <p className="seller-muted">No seller payment entries yet.</p>}<SellerProtectedNote>Payment state is your ledger entry, not a provider payment confirmation. The customer payment route remains separate from Razorpay subscription billing.</SellerProtectedNote></SellerPanel>;
}

export function SellerOrderEdit({ orderId }: { orderId: string }) {
  const [detail, setDetail] = useState<DetailResponse | null>(null); const [status, setStatus] = useState(""); const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { sellerFetch<DetailResponse>(`/api/orders/${encodeURIComponent(orderId)}/`).then((value) => { setDetail(value); setStatus(value.order.status); }).catch((reason) => setMessage(responseError(reason))).finally(() => setLoading(false)); }, [orderId]);
  async function save(event: FormEvent) { event.preventDefault(); setBusy(true); setMessage(null); try { await sellerFetch(`/api/orders/${encodeURIComponent(orderId)}/`, { method: "PATCH", body: JSON.stringify({ status }) }); window.location.assign(`/dashboard/orders/${encodeURIComponent(orderId)}/`); } catch (reason) { setMessage(responseError(reason)); setBusy(false); } }
  if (loading) return <div className="seller-content"><SellerLoading rows={5} /></div>;
  if (!detail) return <div className="seller-content"><SellerError message={message ?? "Order not found."} /></div>;
  return <div className="seller-content"><SellerPageHeader eyebrow={detail.order.public_reference} title="Edit order status" description="The server validates each status transition and inventory consequence." backHref={`/dashboard/orders/${orderId}/`} /><SellerPanel title="Status transition"><form className="seller-form" onSubmit={save}>{message && <SellerNotice kind="error">{message}</SellerNotice>}<Field label="New status" hint="Allowed transitions are enforced by the database RPC."><select value={status} onChange={(event) => setStatus(event.target.value)}>{["NEW", "CONFIRMED", "PROCESSING", "COMPLETED", "CANCELLED"].map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></Field><SellerProtectedNote>Confirming may decrement inventory. Cancellation can restore stock only when the server has a matching inventory ledger.</SellerProtectedNote><SellerFormActions busy={busy} submitLabel="Save order status" onCancel={() => window.location.assign(`/dashboard/orders/${orderId}/`)} /></form></SellerPanel></div>;
}
