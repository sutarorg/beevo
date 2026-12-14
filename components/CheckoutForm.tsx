"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { IconArrowRight, IconCheck, IconShield } from "@/components/Icons";
import { useStoreCart, sendStorefrontAnalytics } from "@/components/StorefrontCart";
import { formatINR } from "@/lib/format";
import { validateGuestCustomer } from "@/lib/order-validation";

export default function CheckoutForm() {
  const router = useRouter();
  const { slug, items, itemCount, clear } = useStoreCart();
  const [name, setName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [landmark, setLandmark] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requiresAddress = useMemo(() => items.some((item) => item.productType === "physical" || item.productType === "hybrid"), [items]);
  const displayTotal = items.reduce((total, item) => total + item.displayUnitPricePaise * item.quantity, 0);

  useEffect(() => {
    setIdempotencyKey(globalThis.crypto?.randomUUID?.() ?? `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    if (items.length) sendStorefrontAnalytics(slug, "checkout_started");
  }, [items.length, slug]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      const customer = validateGuestCustomer({
        name,
        whatsappNumber,
        ...(email ? { email } : {}),
        ...(notes ? { notes } : {}),
        ...(requiresAddress ? { deliveryAddress: { line1, line2, city, state, postalCode, landmark } } : {}),
      });
      if (!items.length) throw new Error("Your cart is empty.");
      setSubmitting(true);
      const response = await fetch(`/api/store/${encodeURIComponent(slug)}/orders/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          items: items.map((item) => ({ productId: item.productId, variantId: item.variantId, quantity: item.quantity, optionValueIds: item.optionValueIds, customInputs: item.customInputs })),
          customer,
          couponCode: couponCode.trim() || undefined,
          idempotencyKey: idempotencyKey || `checkout-${Date.now()}`,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message ?? "We could not create your order.");
      clear();
      router.push(data.confirmationPath);
    } catch (submissionError) {
      setError(submissionError instanceof Error ? submissionError.message : "We could not create your order.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!items.length) return <div className="store-empty card"><h2 className="h-md">Your cart is empty.</h2><p className="lead">Add a product before starting checkout.</p><a className="btn btn-dark" href={`/store/${slug}/`}>Browse products <IconArrowRight /></a></div>;

  return <form className="checkout-layout" onSubmit={submit}><div className="checkout-form card"><span className="eyebrow">Guest checkout</span><h1 className="h-md">Your details</h1><p className="checkout-intro">You do not need a BEEVO account. We only ask for the details the seller needs to respond on WhatsApp.</p><div className="form-grid"><label>Name<input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required maxLength={120} /></label><label>WhatsApp number<input value={whatsappNumber} onChange={(event) => setWhatsappNumber(event.target.value)} autoComplete="tel" inputMode="tel" placeholder="98765 43210" required /></label><label className="full">Email <span className="optional">optional</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={254} /></label><label className="full">Notes <span className="optional">optional</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} placeholder="Anything the seller should know?" /></label></div>{requiresAddress ? <div className="checkout-address"><h2>Delivery address</h2><p>At least one item in this cart needs physical delivery.</p><div className="form-grid"><label className="full">Address line 1<input value={line1} onChange={(event) => setLine1(event.target.value)} autoComplete="street-address" required maxLength={200} /></label><label className="full">Address line 2 <span className="optional">optional</span><input value={line2} onChange={(event) => setLine2(event.target.value)} maxLength={200} /></label><label>City<input value={city} onChange={(event) => setCity(event.target.value)} autoComplete="address-level2" required maxLength={80} /></label><label>State<input value={state} onChange={(event) => setState(event.target.value)} autoComplete="address-level1" required maxLength={80} /></label><label>PIN code<input value={postalCode} onChange={(event) => setPostalCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="postal-code" required /></label><label>Landmark <span className="optional">optional</span><input value={landmark} onChange={(event) => setLandmark(event.target.value)} maxLength={120} /></label></div></div> : <div className="digital-note"><IconCheck /> This cart contains digital-only fulfilment. No physical address is required.</div>}<div className="checkout-coupon"><label>Discount code <span className="optional">optional</span><input value={couponCode} onChange={(event) => setCouponCode(event.target.value.toUpperCase())} maxLength={40} pattern="[A-Z0-9][A-Z0-9_-]{2,39}" placeholder="WELCOME10" autoComplete="off" /></label><small>The seller&apos;s server checks this code against the current order subtotal when you submit.</small></div>{error && <div className="form-message error" role="alert">{error}</div>}<button className="btn btn-dark checkout-submit" type="submit" disabled={submitting}>{submitting ? "Checking availability…" : "Create order request"} <IconArrowRight /></button><p className="checkout-legal"><IconShield /> Your order is created with a server-checked snapshot. Stock is not decremented until the seller confirms it.</p></div><aside className="card checkout-summary"><span className="eyebrow">Review</span><h2 className="h-md">{itemCount} item{itemCount === 1 ? "" : "s"}</h2><div className="checkout-items">{items.map((item) => <div key={`${item.productId}-${item.variantId}-${item.optionValueIds.join("-")}`}><span>{item.quantity} × {item.productName}{item.variantLabel ? ` · ${item.variantLabel}` : ""}</span><strong>{formatINR(item.displayUnitPricePaise * item.quantity)}</strong></div>)}</div><div className="checkout-total"><span>Estimated total</span><strong>{formatINR(displayTotal)}</strong></div><p>Prices shown here are display estimates. The server calculates the authoritative total and any valid discount in integer paise when you submit.</p></aside></form>;
}
