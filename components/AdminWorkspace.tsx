"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PLANS } from "@/lib/site";
import { formatINR } from "@/lib/format";
import { IconCheck, IconClock, IconPackage, IconReceipt, IconShield, IconStore, IconUsers, IconZap } from "@/components/Icons";

type Overview = {
  counts: Record<string, number>;
  sellers: Array<{ id: string; email: string; full_name: string | null; whatsapp_number: string | null; created_at: string }>;
  stores: Array<{ id: string; name: string; slug: string; owner_id: string; lifecycle_status: string; is_published: boolean; selected_plan_id: string | null; created_at: string }>;
  products: Array<{ id: string; name: string; store_id: string; publication_status: string; available: boolean; created_at: string }>;
  subscriptions: Array<{ id: string; store_id: string; plan_id: string; status: string; current_period_start: string | null; current_period_end: string | null; created_at: string }>;
  payments: Array<{ id: string; status: string; amount_paise: number; currency: string; created_at: string; razorpay_order_id: string | null; razorpay_payment_id: string | null }>;
  sellerPayments: Array<{ id: string; store_id: string; order_id: string; amount_paise: number; method: string; note: string | null; recorded_at: string }>;
  contacts: Array<{ id: string; name: string; email: string; subject: string | null; message: string; status: string; created_at: string }>;
  outbox: Array<{ id: string; status: string; attempts: number; next_attempt_at: string; last_error: string | null }>;
  webhooks: Array<{ id: string; event_id: string; event_name: string; status: string; received_at: string; processed_at: string | null; last_error: string | null }>;
  jobs: Array<{ id: string; job_name: string; status: string; started_at: string; finished_at: string | null; result: Record<string, unknown>; error_message: string | null }>;
  audits: Array<{ id: string; actor_id: string | null; action: string; entity: string; entity_id: string | null; payload: Record<string, unknown>; created_at: string }>;
};

const tabs = ["overview", "sellers", "stores", "content", "subscriptions", "payments", "support", "outbox", "system", "audit"] as const;

export default function AdminWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTab = searchParams.get("tab");
  const initialTab = tabs.includes(requestedTab as (typeof tabs)[number]) ? requestedTab as (typeof tabs)[number] : "overview";
  const [data, setData] = useState<Overview | null>(null);
  const tab = tabs.includes(requestedTab as (typeof tabs)[number]) ? requestedTab as (typeof tabs)[number] : initialTab;
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [action, setAction] = useState("unpublished");
  const [plan, setPlan] = useState("quarterly");
  const [selectedStore, setSelectedStore] = useState("");

  async function load() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/overview/", { credentials: "same-origin" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error?.message ?? "Could not load admin overview");
      setData(payload);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load admin overview");
    } finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  function selectTab(nextTab: (typeof tabs)[number]) {
    router.replace(nextTab === "overview" ? "/admin/" : `/admin/?tab=${nextTab}`, { scroll: false });
  }

  async function intervene(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedStore || reason.trim().length < 5) return;
    setMessage(null);
    const body = action === "extend_subscription"
      ? { action, storeId: selectedStore, planId: plan, reason }
      : { action: "set_lifecycle", storeId: selectedStore, status: action, reason };
    const response = await fetch("/api/admin/actions/", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage(payload.error?.message ?? "The admin action failed"); return; }
    setMessage("Intervention applied and appended to the audit log.");
    setReason("");
    await load();
  }

  if (loading && !data) return <div className="workspace-empty">Loading protected admin workspace…</div>;
  if (!data) return <div className="form-message error" role="alert">{message ?? "Admin overview unavailable."}</div>;
  const count = (key: string) => data.counts[key] ?? 0;
  return <div className="admin-workspace">
    <div className="workspace-head"><div><span className="eyebrow"><IconShield /> Protected operations</span><h1 className="h-lg" style={{ marginTop: 14 }}>Super-admin console</h1><p className="lead">Merchant, store, subscription, payment, support, content and system views. No impersonation is available.</p></div><button className="btn btn-ghost" type="button" onClick={() => void load()}><IconClock /> Refresh</button></div>
    {message && <div className="form-message success" role="status"><IconCheck /> {message}</div>}
    <nav className="admin-tabs" aria-label="Admin views">{tabs.map((item) => <button type="button" key={item} className={tab === item ? "active" : ""} aria-current={tab === item ? "page" : undefined} onClick={() => selectTab(item)}>{item}</button>)}</nav>
    {tab === "overview" && <><div className="admin-metric-grid">{[["merchants", "Merchants", IconUsers], ["stores", "Stores", IconStore], ["products", "Catalogue records", IconPackage], ["activeSubscriptions", "Active subscriptions", IconShield], ["payments", "Payment attempts", IconReceipt], ["contacts", "Support submissions", IconZap], ["analyticsEvents", "Real analytics events", IconCheck]].map(([key, label, Icon]) => <article className="card admin-metric" key={String(key)}><Icon /><strong>{count(String(key))}</strong><span>{String(label)}</span></article>)}</div><section className="admin-intervention card"><div><span className="eyebrow"><IconShield /> Audited intervention</span><h2 className="h-md" style={{ marginTop: 8 }}>Change one store with a reason</h2><p>Actions are server-authorized, bounded and appended to the audit log. This console cannot sign in as a seller or view their session.</p></div><form className="admin-action-form" onSubmit={intervene}><label>Store<select value={selectedStore} onChange={(event) => setSelectedStore(event.target.value)} required><option value="">Choose a store</option>{data.stores.map((store) => <option value={store.id} key={store.id}>{store.name} · {store.slug}</option>)}</select></label><label>Action<select value={action} onChange={(event) => setAction(event.target.value)}><option value="unpublished">Make private</option><option value="paused">Pause store</option><option value="suspended">Suspend store</option><option value="published">Restore public access</option><option value="extend_subscription">Grant one fixed term</option></select></label>{action === "extend_subscription" && <label>Term<select value={plan} onChange={(event) => setPlan(event.target.value)}>{PLANS.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.priceLabel}</option>)}</select></label>}<label>Reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={500} rows={3} required placeholder="Required for the append-only audit record" /></label><button className="btn btn-dark" type="submit">Apply audited action</button></form></section></>}
    {tab === "sellers" && <section className="admin-table-section"><h2 className="h-md">Seller registry</h2><p className="note">Auth identities and profile records only. Admin access is still controlled by the separate admin_users registry.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Seller</th><th>WhatsApp</th><th>Created</th></tr></thead><tbody>{data.sellers.map((seller) => <tr key={seller.id}><td><strong>{seller.full_name || "Unnamed seller"}</strong><small>{seller.email}</small><code>{seller.id}</code></td><td>{seller.whatsapp_number ?? "—"}</td><td>{new Date(seller.created_at).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div></section>}
    {tab === "stores" && <section className="admin-table-section"><h2 className="h-md">Merchant and store view</h2><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Store</th><th>Owner ID</th><th>Lifecycle</th><th>Plan intent</th><th>Created</th></tr></thead><tbody>{data.stores.map((store) => <tr key={store.id}><td><strong>{store.name}</strong><small>{store.slug}</small></td><td><code>{store.owner_id}</code></td><td><span className={`status status-${store.lifecycle_status}`}>{store.lifecycle_status}</span></td><td>{store.selected_plan_id ?? "—"}</td><td>{new Date(store.created_at).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div></section>}
    {tab === "content" && <section className="admin-table-section"><h2 className="h-md">Content and catalogue view</h2><p className="note">Operational catalogue records only. Product data stays scoped to the selected merchant in seller views; this table does not expose customer order content.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Store ID</th><th>Publication</th><th>Available</th><th>Created</th></tr></thead><tbody>{data.products.map((product) => <tr key={product.id}><td>{product.name}</td><td><code>{product.store_id}</code></td><td>{product.publication_status}</td><td>{product.available ? "Yes" : "No"}</td><td>{new Date(product.created_at).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div></section>}
    {tab === "subscriptions" && <section className="admin-table-section"><h2 className="h-md">BEEVO subscription periods</h2><p className="note">These records represent merchant subscriptions, not seller-customer order payments. Plan IDs and dates come from the persisted subscription ledger.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Store ID</th><th>Plan</th><th>Status</th><th>Period</th><th>Created</th></tr></thead><tbody>{data.subscriptions.map((subscription) => <tr key={subscription.id}><td><code>{subscription.store_id}</code></td><td>{subscription.plan_id}</td><td><span className={`status status-${subscription.status}`}>{subscription.status}</span></td><td>{subscription.current_period_start ? new Date(subscription.current_period_start).toLocaleDateString("en-IN") : "—"} → {subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString("en-IN") : "—"}</td><td>{new Date(subscription.created_at).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div></section>}
    {tab === "payments" && <section className="admin-table-section"><h2 className="h-md">Subscription payment view</h2><p className="note">Only BEEVO subscription payment identifiers and state are shown. Seller-customer orders are not Razorpay payments.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>State</th><th>Amount</th><th>Razorpay order</th><th>Payment</th><th>Created</th></tr></thead><tbody>{data.payments.map((payment) => <tr key={payment.id}><td><span className={`status status-${payment.status}`}>{payment.status}</span></td><td>{formatINR(payment.amount_paise)}</td><td><code>{payment.razorpay_order_id ?? "—"}</code></td><td><code>{payment.razorpay_payment_id ?? "—"}</code></td><td>{new Date(payment.created_at).toLocaleString("en-IN")}</td></tr>)}</tbody></table></div><h3 style={{ marginTop: 30 }}>Seller-reported order payments</h3><p className="note">These are seller-entered records for customer order follow-up, not provider-verified payments and not BEEVO subscription revenue.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Amount</th><th>Method</th><th>Store</th><th>Order</th><th>Recorded</th></tr></thead><tbody>{data.sellerPayments.map((payment) => <tr key={payment.id}><td>{formatINR(payment.amount_paise)}</td><td>{payment.method.replace("_", " ")}</td><td><code>{payment.store_id}</code></td><td><code>{payment.order_id}</code></td><td>{new Date(payment.recorded_at).toLocaleString("en-IN")}</td></tr>)}</tbody></table></div></section>}
    {tab === "support" && <section className="admin-table-section"><h2 className="h-md">Support and email outbox</h2><div className="admin-support-list">{data.contacts.map((contact) => <article className="card" key={contact.id}><div><span className={`status status-${contact.status}`}>{contact.status}</span><h3>{contact.subject || "New enquiry"}</h3><p>{contact.name} · <a href={`mailto:${contact.email}`}>{contact.email}</a></p></div><p>{contact.message}</p><small>{new Date(contact.created_at).toLocaleString("en-IN")}</small></article>)}</div><h3 style={{ marginTop: 32 }}>Outbox retries</h3><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Status</th><th>Attempts</th><th>Next retry</th><th>Last error</th></tr></thead><tbody>{data.outbox.map((item) => <tr key={item.id}><td>{item.status}</td><td>{item.attempts}</td><td>{new Date(item.next_attempt_at).toLocaleString("en-IN")}</td><td>{item.last_error ?? "—"}</td></tr>)}</tbody></table></div></section>}
    {tab === "outbox" && <section className="admin-table-section"><h2 className="h-md">Transactional email outbox</h2><p className="note">Queued and failed delivery records only. This view does not claim that a customer or seller received an email.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Status</th><th>Attempts</th><th>Next retry</th><th>Last error</th></tr></thead><tbody>{data.outbox.map((item) => <tr key={item.id}><td><span className={`status status-${item.status}`}>{item.status}</span></td><td>{item.attempts}</td><td>{new Date(item.next_attempt_at).toLocaleString("en-IN")}</td><td>{item.last_error ?? "—"}</td></tr>)}</tbody></table></div></section>}
    {tab === "audit" && <section className="admin-table-section"><h2 className="h-md">Append-only audit logs</h2><p className="note">Privileged actions are written server-side. This screen does not expose secrets or allow edits.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Action</th><th>Entity</th><th>Actor</th><th>Time</th></tr></thead><tbody>{data.audits.map((item) => <tr key={item.id}><td>{item.action}</td><td>{item.entity} · {item.entity_id ?? "system"}</td><td><code>{item.actor_id ?? "system"}</code></td><td>{new Date(item.created_at).toLocaleString("en-IN")}</td></tr>)}</tbody></table></div></section>}
    {tab === "system" && <section className="admin-system-grid"><article className="card"><h2 className="h-md">Webhook deliveries</h2>{data.webhooks.map((item) => <p className="admin-list-row" key={item.id}><span><b>{item.event_name}</b><small>{item.event_id}</small></span><em>{item.status}</em></p>)}</article><article className="card"><h2 className="h-md">Scheduled job runs</h2>{data.jobs.map((item) => <p className="admin-list-row" key={item.id}><span><b>{item.job_name}</b><small>{new Date(item.started_at).toLocaleString("en-IN")}</small></span><em>{item.status}</em></p>)}</article><article className="card"><h2 className="h-md">Append-only audit</h2>{data.audits.map((item) => <p className="admin-list-row" key={item.id}><span><b>{item.action}</b><small>{item.entity} · {item.entity_id ?? "system"}</small></span><em>{new Date(item.created_at).toLocaleDateString("en-IN")}</em></p>)}</article></section>}
  </div>;
}
