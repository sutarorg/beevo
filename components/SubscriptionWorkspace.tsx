"use client";

import { useEffect, useState } from "react";
import { formatINR } from "@/lib/format";
import { IconClock, IconReceipt, IconShield, IconZap } from "@/components/Icons";
import { PaymentStatusMessage, SubscriptionPlanPicker } from "@/components/SubscriptionPurchase";
import { ErrorState, PageHeader } from "@/components/dashboard/DashboardPrimitives";

type Subscription = {
  id: string;
  plan_id: string;
  status: string;
  access_source?: string | null;
  current_period_start?: string | null;
  current_period_end?: string | null;
  expired_at?: string | null;
  created_at: string;
  plan?: { id: string; name: string; months: number; price_paise: number } | null;
  payments: Array<{ id: string; amount_paise: number; status: string; provider_status?: string | null; razorpay_order_id?: string | null; razorpay_payment_id?: string | null; created_at: string; verified_at?: string | null; activated_at?: string | null; failure_code?: string | null; plan?: { name: string } | null }>;
};

export default function SubscriptionWorkspace({ result }: { result?: string }) {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [store, setStore] = useState<{ lifecycleStatus: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  async function load() {
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch("/api/subscriptions/", { credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message ?? "Could not load subscription status");
      setSubscriptions(data.subscriptions ?? []);
      setStore(data.store ?? null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load subscription status");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  const current = subscriptions.find((subscription) => subscription.status === "active") ?? subscriptions[0];
  const end = current?.current_period_end ? new Date(current.current_period_end) : null;
  const active = current?.status === "active" && end && end.getTime() > now;
  return <div className="subscription-workspace">
    <PageHeader eyebrow="BEEVO subscription" title="Plan and payment history" description="Manual renewal for your BEEVO merchant subscription. This is separate from seller-customer order requests." icon={IconZap} actions={<div className="dashboard-header-note"><IconShield /> No recurring mandate</div>} />
    <PaymentStatusMessage result={result} />
    {message && <ErrorState message={message} onRetry={() => void load()} />}
    <div className="subscription-summary-grid">
      <article className="card dashboard-card"><span className="feat-icon"><IconShield /></span><h2 className="h-md">Current access</h2>{loading ? <p>Loading verified status…</p> : active ? <><strong className="subscription-active">Active · {current?.plan?.name ?? current?.plan_id}</strong><p>Access through {end?.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}.</p><p className="note">Expiry preserves your seller data and renewal history, but gated workspace changes remain unavailable until you renew.</p></> : <><strong className="subscription-expired">No active subscription</strong><p>Your seller data is preserved. Choose a term below to start or renew.</p><p className="note">A browser callback never activates access; Razorpay payment, amount, currency and webhook state are verified on BEEVO&apos;s server.</p></>}</article>
      <article className="card dashboard-card"><span className="feat-icon"><IconClock /></span><h2 className="h-md">Store access</h2><p className={`status status-${store?.lifecycleStatus ?? "unknown"}`}>{store?.lifecycleStatus ?? "Loading"}</p><p>Public storefront purchases require a published store and a future verified subscription period.</p></article>
    </div>
    <section className="subscription-renew"><div><span className="eyebrow">Choose a fixed term</span><h2 className="h-md" style={{ marginTop: 10 }}>Renew manually</h2><p>₹299 / 1 month · ₹799 / 3 months · ₹2,499 / 12 months. Same product features on every term.</p></div><SubscriptionPlanPicker /></section>
    <section className="subscription-history"><div className="workspace-head"><div><span className="eyebrow"><IconReceipt /> Verified history</span><h2 className="h-md" style={{ marginTop: 10 }}>Subscription periods and payments</h2></div></div>{loading ? <p>Loading history…</p> : subscriptions.length === 0 ? <div className="card workspace-empty"><IconReceipt /><p>No subscription payment has been recorded yet.</p></div> : subscriptions.map((subscription) => <article className="card subscription-history-card" key={subscription.id}><div><span className={`status status-${subscription.status}`}>{subscription.status}</span><h3>{subscription.plan?.name ?? subscription.plan_id}</h3><p>{subscription.current_period_start ? new Date(subscription.current_period_start).toLocaleDateString("en-IN") : "Not started"} → {subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString("en-IN") : "Pending verification"}</p></div><div className="subscription-payments">{subscription.payments.length === 0 ? <small>No payment attempts</small> : subscription.payments.map((payment) => <div key={payment.id}><span>{new Date(payment.created_at).toLocaleString("en-IN")}</span><strong>{formatINR(payment.amount_paise)}</strong><em className={`status status-${payment.status}`}>{payment.status}</em>{payment.razorpay_payment_id && <small>{payment.razorpay_payment_id}</small>}</div>)}</div></article>)}</section>
  </div>;
}
