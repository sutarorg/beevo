"use client";

import { useState } from "react";
import Link from "next/link";
import { PLANS, type Plan } from "@/lib/site";
import { formatINR } from "@/lib/format";
import { IconArrowRight, IconCheck, IconShield } from "@/components/Icons";

type RazorpayCheckout = {
  open: () => void;
};

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayCheckout;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let checkoutScriptPromise: Promise<void> | null = null;
function loadRazorpayCheckout(attempt = 0): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Checkout is only available in a browser"));
  if (window.Razorpay) return Promise.resolve();
  if (checkoutScriptPromise) return checkoutScriptPromise;
  checkoutScriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://checkout.razorpay.com/v1/checkout.js?retry=${attempt}`;
    script.async = true;
    script.onload = () => { if (window.Razorpay) resolve(); else reject(new Error("Razorpay Checkout loaded without its API")); };
    script.onerror = () => {
      checkoutScriptPromise = null;
      if (attempt < 2) window.setTimeout(() => loadRazorpayCheckout(attempt + 1).then(resolve, reject), 250 * (attempt + 1));
      else reject(new Error("Razorpay Checkout could not load after three attempts. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });
  return checkoutScriptPromise;
}

export default function SubscriptionPurchase({ plan, compact = false, redirectTo = "/dashboard/subscription/" }: { plan: Plan; compact?: boolean; redirectTo?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function startPayment() {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/subscriptions/orders/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (data.error?.code === "unauthenticated") {
          setMessage("Log in or create your store before starting a subscription.");
        } else {
          setMessage(data.error?.message ?? "We could not start this payment.");
        }
        return;
      }
      await loadRazorpayCheckout();
      if (!window.Razorpay || !data.keyId) throw new Error("Razorpay Checkout is not configured");
      const checkout = new window.Razorpay({
        key: data.keyId,
        amount: data.amountPaise,
        currency: data.currency,
        name: data.checkoutName,
        description: data.checkoutDescription,
        order_id: data.orderId,
        prefill: { email: data.email ?? "" },
        theme: { color: "#174b3b" },
        modal: { ondismiss: () => { setBusy(false); setMessage("Checkout was cancelled. No subscription access was changed; you can retry when ready."); } },
        handler: async (result: { razorpay_payment_id?: string; razorpay_order_id?: string; razorpay_signature?: string }) => {
          try {
            const verifyResponse = await fetch("/api/subscriptions/verify/", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({
                razorpayPaymentId: result.razorpay_payment_id,
                razorpayOrderId: result.razorpay_order_id,
                razorpaySignature: result.razorpay_signature,
              }),
            });
            const verifyData = await verifyResponse.json().catch(() => ({}));
            if (!verifyResponse.ok) throw new Error(verifyData.error?.message ?? "The payment could not be verified.");
            const destination = redirectTo.includes("?") ? `${redirectTo}&result=${verifyData.activated ? "success" : "pending"}` : `${redirectTo}?result=${verifyData.activated ? "success" : "pending"}`;
            window.location.assign(destination);
          } catch (error) {
            setMessage(error instanceof Error ? error.message : "The payment could not be verified. We will reconcile it automatically.");
            setBusy(false);
          }
        },
      });
      checkout.open();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not open Razorpay Checkout.");
      setBusy(false);
    }
  }

  return <div className={compact ? "subscription-purchase compact" : "subscription-purchase"}>
    <button className={`btn ${plan.id === "quarterly" ? "btn-lime" : "btn-dark"}`} type="button" onClick={startPayment} disabled={busy} style={{ width: "100%", marginTop: 16 }}>
      {busy ? "Opening secure checkout…" : message ? "Retry secure checkout" : "Subscribe"} {!busy && <IconArrowRight />}
    </button>
    {message && <p className="form-message error" role="alert">{message} <Link href="/login/">Log in</Link></p>}
    <small className="subscription-safe-note"><IconShield /> Server-verified Razorpay payment · manual renewal · no mandate</small>
  </div>;
}

export function SubscriptionPlanPicker({ redirectTo = "/dashboard/subscription/" }: { redirectTo?: string } = {}) {
  return <div className="subscription-picker subscription-plan-cards" aria-label="BEEVO subscription plans">{PLANS.map((plan) => <article className={`card subscription-picker-row subscription-plan-card ${plan.id === "quarterly" ? "is-featured" : ""}`} key={plan.id}><div><span className="subscription-plan-kicker">{plan.id === "quarterly" ? "Most popular" : "BEEVO plan"}</span><strong>{plan.name}</strong><span>{formatINR(plan.pricePaise)} · {plan.per}</span><small>{plan.blurb}</small></div><SubscriptionPurchase plan={plan} compact redirectTo={redirectTo} /></article>)}</div>;
}

export function PaymentStatusMessage({ result }: { result: string | undefined }) {
  if (result === "success") return <div className="form-message success" role="status"><IconCheck /> Payment verified and subscription activated by the server.</div>;
  if (result === "pending") return <div className="form-message success" role="status"><IconShield /> Payment received by checkout and awaiting Razorpay capture/webhook reconciliation.</div>;
  if (result === "failed") return <div className="form-message error" role="alert">Payment was not activated. Check the payment history or start a new manual renewal.</div>;
  if (result === "cancelled") return <div className="form-message" role="status"><IconShield /> Checkout was cancelled. Your store access was not changed.</div>;
  if (result === "access_unavailable") return <div className="form-message error" role="alert"><IconShield /> We could not verify your subscription access. No dashboard access was granted; try again after the subscription service is available.</div>;
  if (result === "expired") return <div className="form-message" role="status"><IconShield /> Your previous subscription has expired. Your seller data is preserved; renew below to restore workspace access.</div>;
  return null;
}
