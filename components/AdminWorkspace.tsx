"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PLANS } from "@/lib/site";
import { formatINR } from "@/lib/format";
import { IconCheck, IconClock, IconPackage, IconReceipt, IconSearch, IconShield, IconStore, IconUsers, IconZap } from "@/components/Icons";
import TrendLineChart from "@/components/charts/TrendLineChart";

type Overview = {
  financial: { activePaidSubscriptions: number; paidMrrPaise: number; verifiedCollectionsPaise: number; trend: Array<{ month_start: string; collections_paise: number; active_paid_subscriptions: number; mrr_paise: number }>; source: string };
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
  const [managedSubscription, setManagedSubscription] = useState<Overview["subscriptions"][number] | null>(null);
  const [tableSearch, setTableSearch] = useState("");
  const [tablePage, setTablePage] = useState(1);
  const TABLE_PAGE_SIZE = 20;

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
  useEffect(() => { setTablePage(1); setTableSearch(""); }, [tab]);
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

  async function manageSubscription(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!managedSubscription || reason.trim().length < 5) return;
    setMessage(null);
    const response = await fetch("/api/admin/actions/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "extend_subscription", storeId: managedSubscription.store_id, planId: plan, reason }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(payload.error?.message ?? "The subscription intervention failed.");
      return;
    }
    setManagedSubscription(null);
    setReason("");
    setMessage("Subscription access updated through the restricted audited RPC.");
    await load();
  }

  if (loading && !data) return <div className="workspace-empty">Loading protected admin workspace…</div>;
  if (!data) return <div className="form-message error" role="alert">{message ?? "Admin overview unavailable."}</div>;
  const paginate = <T,>(items: T[]) => { const term = tableSearch.trim().toLowerCase(); const filtered = term ? items.filter((item) => JSON.stringify(item).toLowerCase().includes(term)) : items; const totalPages = Math.max(1, Math.ceil(filtered.length / TABLE_PAGE_SIZE)); const safePage = Math.min(tablePage, totalPages); return { rows: filtered.slice((safePage - 1) * TABLE_PAGE_SIZE, safePage * TABLE_PAGE_SIZE), total: filtered.length, totalPages, page: safePage }; };
  const sellerRows = paginate(data.sellers); const storeRows = paginate(data.stores); const productRows = paginate(data.products); const subscriptionRows = paginate(data.subscriptions); const paymentRows = paginate(data.payments); const sellerPaymentRows = paginate(data.sellerPayments);
  const count = (key: string) => data.counts[key] ?? 0;
  const pager = (total: number, totalPages: number, page: number) => <div className="admin-table-pagination"><span>{total} matching record{total === 1 ? "" : "s"}</span><div><button className="btn btn-ghost" type="button" disabled={page <= 1} onClick={() => setTablePage((current) => current - 1)}>Previous</button><strong>Page {page} of {totalPages}</strong><button className="btn btn-ghost" type="button" disabled={page >= totalPages} onClick={() => setTablePage((current) => current + 1)}>Next</button></div></div>;
  const searchableTab = ["sellers", "stores", "content", "subscriptions", "payments"].includes(tab);
  return <div className="admin-workspace">
    <div className="workspace-head"><div><span className="eyebrow"><IconShield /> Protected operations</span><h1 className="h-lg" style={{ marginTop: 14 }}>Super-admin console</h1><p className="lead">Merchant, store, subscription, payment, support, content and system views. No impersonation is available.</p></div><button className="btn btn-ghost" type="button" onClick={() => void load()}><IconClock /> Refresh</button></div>
    {message && <div className="form-message success" role="status"><IconCheck /> {message}</div>}
    <nav className="admin-tabs" aria-label="Admin views">{tabs.map((item) => <button type="button" key={item} className={tab === item ? "active" : ""} aria-current={tab === item ? "page" : undefined} onClick={() => selectTab(item)}>{item}</button>)}</nav>
    {searchableTab && <div className="admin-table-tools"><label className="search-field"><IconSearch /><span className="sr-only">Search current table</span><input value={tableSearch} onChange={(event) => { setTableSearch(event.target.value); setTablePage(1); }} placeholder={`Search ${tab}`} /></label><span>Searchable persisted records; this view paginates the loaded set.</span></div>}
    {tab === "overview" && <><section className="admin-finance-hero"><div className="admin-finance-copy"><span className="eyebrow"><IconReceipt /> Platform finance</span><h2 className="h-md">Verified subscription run rate</h2><p>Only active paid BEEVO subscriptions and provider-verified subscription collections. Seller-customer order requests and seller-recorded payments are excluded.</p></div><div className="admin-finance-cards"><article className="card admin-finance-card"><span>Paid MRR equivalent</span><strong>{formatINR(data.financial.paidMrrPaise)}</strong><small>Fixed plan price ÷ plan months</small></article><article className="card admin-finance-card"><span>Verified collections</span><strong>{formatINR(data.financial.verifiedCollectionsPaise)}</strong><small>Captured, INR, provider verified</small></article><article className="card admin-finance-card"><span>Active paid subscriptions</span><strong>{data.financial.activePaidSubscriptions.toLocaleString("en-IN")}</strong><small>Current paid period only</small></article></div></section><section className="admin-finance-chart card"><div className="panel-heading"><div><span className="overview-card-label">12-month ledger</span><h2 className="h-md">Collections and paid run rate</h2></div><span className="panel-disclaimer">Server aggregate · no sample cap</span></div><TrendLineChart data={data.financial.trend.map((row) => ({ date: row.month_start, label: new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(row.month_start)), collections: row.collections_paise, mrr: row.mrr_paise }))} series={[{ key: "collections", label: "Verified collections", color: "#1d4f3e", currency: true }, { key: "mrr", label: "Paid MRR equivalent", color: "#86b739", currency: true }]} emptyTitle="No verified subscription ledger activity" emptyDetail="Provider-verified subscription records will appear after a captured payment." /></section><div className="admin-metric-grid">{[["merchants", "Merchants", IconUsers], ["stores", "Stores", IconStore], ["products", "Catalogue records", IconPackage], ["activeSubscriptions", "Active subscriptions", IconShield], ["payments", "Payment attempts", IconReceipt], ["contacts", "Support submissions", IconZap], ["analyticsEvents", "Real analytics events", IconCheck]].map(([key, label, Icon]) => <article className="card admin-metric" key={String(key)}><Icon /><strong>{count(String(key))}</strong><span>{String(label)}</span></article>)}</div><section className="admin-intervention card"><div><span className="eyebrow"><IconShield /> Audited intervention</span><h2 className="h-md" style={{ marginTop: 8 }}>Change one store with a reason</h2><p>Actions are server-authorized, bounded and appended to the audit log. This console cannot sign in as a seller or view their session.</p></div><form className="admin-action-form" onSubmit={intervene}><label>Store<select value={selectedStore} onChange={(event) => setSelectedStore(event.target.value)} required><option value="">Choose a store</option>{data.stores.map((store) => <option value={store.id} key={store.id}>{store.name} · {store.slug}</option>)}</select></label><label>Action<select value={action} onChange={(event) => setAction(event.target.value)}><option value="unpublished">Make private</option><option value="paused">Pause store</option><option value="suspended">Suspend store</option><option value="published">Restore public access</option><option value="extend_subscription">Grant one fixed term</option></select></label>{action === "extend_subscription" && <label>Term<select value={plan} onChange={(event) => setPlan(event.target.value)}>{PLANS.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.priceLabel}</option>)}</select></label>}<label>Reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={500} rows={3} required placeholder="Required for the append-only audit record" /></label><button className="btn btn-dark" type="submit">Apply audited action</button></form></section></>}
    {tab === "sellers" && <section className="admin-table-section"><h2 className="h-md">Seller registry</h2><p className="note">Auth identities and profile records only. Admin access is still controlled by the separate admin_users registry.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Seller</th><th>WhatsApp</th><th>Created</th></tr></thead><tbody>{sellerRows.rows.map((seller) => <tr key={seller.id}><td><strong>{seller.full_name || "Unnamed seller"}</strong><small>{seller.email}</small><code>{seller.id}</code></td><td>{seller.whatsapp_number ?? "—"}</td><td>{new Date(seller.created_at).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div>{pager(sellerRows.total, sellerRows.totalPages, sellerRows.page)}</section>}
    {tab === "stores" && <section className="admin-table-section"><h2 className="h-md">Merchant and store view</h2><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Store</th><th>Owner ID</th><th>Lifecycle</th><th>Plan intent</th><th>Created</th></tr></thead><tbody>{storeRows.rows.map((store) => <tr key={store.id}><td><strong>{store.name}</strong><small>{store.slug}</small></td><td><code>{store.owner_id}</code></td><td><span className={`status status-${store.lifecycle_status}`}>{store.lifecycle_status}</span></td><td>{store.selected_plan_id ?? "—"}</td><td>{new Date(store.created_at).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div>{pager(storeRows.total, storeRows.totalPages, storeRows.page)}</section>}
    {tab === "content" && <section className="admin-table-section"><h2 className="h-md">Content and catalogue view</h2><p className="note">Operational catalogue records only. Product data stays scoped to the selected merchant in seller views; this table does not expose customer order content.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Store ID</th><th>Publication</th><th>Available</th><th>Created</th></tr></thead><tbody>{productRows.rows.map((product) => <tr key={product.id}><td>{product.name}</td><td><code>{product.store_id}</code></td><td>{product.publication_status}</td><td>{product.available ? "Yes" : "No"}</td><td>{new Date(product.created_at).toLocaleDateString("en-IN")}</td></tr>)}</tbody></table></div>{pager(productRows.total, productRows.totalPages, productRows.page)}</section>}
    {tab === "subscriptions" && <section className="admin-table-section"><h2 className="h-md">BEEVO subscription periods</h2><p className="note">These records represent merchant subscriptions, not seller-customer order payments. Plan IDs and dates come from the persisted subscription ledger. Manage access is row-level, reason-required and written by the restricted server RPC.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Store ID</th><th>Plan</th><th>Status</th><th>Period</th><th>Created</th><th /></tr></thead><tbody>{subscriptionRows.rows.map((subscription) => <tr key={subscription.id}><td><code>{subscription.store_id}</code></td><td>{subscription.plan_id}</td><td><span className={`status status-${subscription.status}`}>{subscription.status}</span></td><td>{subscription.current_period_start ? new Date(subscription.current_period_start).toLocaleDateString("en-IN") : "—"} → {subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString("en-IN") : "—"}</td><td>{new Date(subscription.created_at).toLocaleDateString("en-IN")}</td><td><button className="text-button" type="button" onClick={() => { setManagedSubscription(subscription); setSelectedStore(subscription.store_id); setPlan(subscription.plan_id); setReason(""); }}>Manage access</button></td></tr>)}</tbody></table></div>{pager(subscriptionRows.total, subscriptionRows.totalPages, subscriptionRows.page)}</section>}
    {tab === "payments" && <section className="admin-table-section"><h2 className="h-md">Subscription payment view</h2><p className="note">Only BEEVO subscription payment identifiers and state are shown. Seller-customer orders are not Razorpay payments.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>State</th><th>Amount</th><th>Razorpay order</th><th>Payment</th><th>Created</th></tr></thead><tbody>{paymentRows.rows.map((payment) => <tr key={payment.id}><td><span className={`status status-${payment.status}`}>{payment.status}</span></td><td>{formatINR(payment.amount_paise)}</td><td><code>{payment.razorpay_order_id ?? "—"}</code></td><td><code>{payment.razorpay_payment_id ?? "—"}</code></td><td>{new Date(payment.created_at).toLocaleString("en-IN")}</td></tr>)}</tbody></table></div>{pager(paymentRows.total, paymentRows.totalPages, paymentRows.page)}<h3 style={{ marginTop: 30 }}>Seller-reported order payments</h3><p className="note">These are seller-entered records for customer order follow-up, not provider-verified payments and not BEEVO subscription revenue.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Amount</th><th>Method</th><th>Store</th><th>Order</th><th>Recorded</th></tr></thead><tbody>{sellerPaymentRows.rows.map((payment) => <tr key={payment.id}><td>{formatINR(payment.amount_paise)}</td><td>{payment.method.replace("_", " ")}</td><td><code>{payment.store_id}</code></td><td><code>{payment.order_id}</code></td><td>{new Date(payment.recorded_at).toLocaleString("en-IN")}</td></tr>)}</tbody></table></div>{pager(sellerPaymentRows.total, sellerPaymentRows.totalPages, sellerPaymentRows.page)}</section>}
    {tab === "support" && <section className="admin-table-section"><h2 className="h-md">Support and email outbox</h2><div className="admin-support-list">{data.contacts.map((contact) => <article className="card" key={contact.id}><div><span className={`status status-${contact.status}`}>{contact.status}</span><h3>{contact.subject || "New enquiry"}</h3><p>{contact.name} · <a href={`mailto:${contact.email}`}>{contact.email}</a></p></div><p>{contact.message}</p><small>{new Date(contact.created_at).toLocaleString("en-IN")}</small></article>)}</div><h3 style={{ marginTop: 32 }}>Outbox retries</h3><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Status</th><th>Attempts</th><th>Next retry</th><th>Last error</th></tr></thead><tbody>{data.outbox.map((item) => <tr key={item.id}><td>{item.status}</td><td>{item.attempts}</td><td>{new Date(item.next_attempt_at).toLocaleString("en-IN")}</td><td>{item.last_error ?? "—"}</td></tr>)}</tbody></table></div></section>}
    {tab === "outbox" && <section className="admin-table-section"><h2 className="h-md">Transactional email outbox</h2><p className="note">Queued and failed delivery records only. This view does not claim that a customer or seller received an email.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Status</th><th>Attempts</th><th>Next retry</th><th>Last error</th></tr></thead><tbody>{data.outbox.map((item) => <tr key={item.id}><td><span className={`status status-${item.status}`}>{item.status}</span></td><td>{item.attempts}</td><td>{new Date(item.next_attempt_at).toLocaleString("en-IN")}</td><td>{item.last_error ?? "—"}</td></tr>)}</tbody></table></div></section>}
    {tab === "audit" && <section className="admin-table-section"><h2 className="h-md">Append-only audit logs</h2><p className="note">Privileged actions are written server-side. This screen does not expose secrets or allow edits.</p><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Action</th><th>Entity</th><th>Actor</th><th>Time</th></tr></thead><tbody>{data.audits.map((item) => <tr key={item.id}><td>{item.action}</td><td>{item.entity} · {item.entity_id ?? "system"}</td><td><code>{item.actor_id ?? "system"}</code></td><td>{new Date(item.created_at).toLocaleString("en-IN")}</td></tr>)}</tbody></table></div></section>}
    {tab === "system" && <section className="admin-system-grid"><article className="card"><h2 className="h-md">Webhook deliveries</h2>{data.webhooks.map((item) => <p className="admin-list-row" key={item.id}><span><b>{item.event_name}</b><small>{item.event_id}</small></span><em>{item.status}</em></p>)}</article><article className="card"><h2 className="h-md">Scheduled job runs</h2>{data.jobs.map((item) => <p className="admin-list-row" key={item.id}><span><b>{item.job_name}</b><small>{new Date(item.started_at).toLocaleString("en-IN")}</small></span><em>{item.status}</em></p>)}</article><article className="card"><h2 className="h-md">Append-only audit</h2>{data.audits.map((item) => <p className="admin-list-row" key={item.id}><span><b>{item.action}</b><small>{item.entity} · {item.entity_id ?? "system"}</small></span><em>{new Date(item.created_at).toLocaleDateString("en-IN")}</em></p>)}</article></section>}
    {managedSubscription && <div className="admin-drawer-layer"><button className="admin-drawer-backdrop" type="button" aria-label="Close subscription manager" onClick={() => setManagedSubscription(null)} /><aside className="admin-drawer card" aria-label="Manage subscription access"><div className="panel-heading"><div><span className="eyebrow"><IconShield /> Restricted RPC</span><h2 className="h-md">Manage subscription</h2></div><button className="icon-button" type="button" aria-label="Close subscription manager" onClick={() => setManagedSubscription(null)}>×</button></div><p className="note">Store <code>{managedSubscription.store_id}</code> · current plan <strong>{managedSubscription.plan_id}</strong>. This grants manual access only; it does not create a Razorpay payment or paid MRR.</p><form className="form" onSubmit={manageSubscription}><label>Grant term<select value={plan} onChange={(event) => setPlan(event.target.value)}>{PLANS.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.priceLabel}</option>)}</select></label><label>Reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} minLength={5} maxLength={500} rows={4} required placeholder="Required for the append-only audit record" /></label><button className="btn btn-dark" type="submit">Apply audited access change <IconCheck /></button></form></aside></div>}
  </div>;
}
