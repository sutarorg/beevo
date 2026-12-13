"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { PLANS } from "@/lib/site";
import { slugifyStoreName } from "@/lib/validation";
import { IconArrowRight, IconCheck, IconShield, IconStore, IconZap } from "@/components/Icons";

type Draft = {
  business_name?: string; business_category?: string; contact_person?: string; store_name?: string; slug?: string;
  store_description?: string; whatsapp_number?: string; business_contact_email?: string; business_contact_phone?: string;
  product_type?: "physical" | "digital" | "hybrid"; product_name?: string; product_description?: string; product_price_paise?: number;
  selected_plan_id?: string; current_step?: number;
};

type State = {
  businessName: string; businessCategory: string; contactPerson: string; storeName: string; slug: string;
  storeDescription: string; whatsappNumber: string; contactEmail: string; contactPhone: string;
  productType: "physical" | "digital" | "hybrid"; productName: string; productDescription: string; productPrice: string;
  selectedPlanId: string; logoFile: File | null;
};

const emptyState: State = { businessName: "", businessCategory: "", contactPerson: "", storeName: "", slug: "", storeDescription: "", whatsappNumber: "", contactEmail: "", contactPhone: "", productType: "physical", productName: "", productDescription: "", productPrice: "", selectedPlanId: "quarterly", logoFile: null };

function fromDraft(draft: Draft | null, email: string | null): State {
  return {
    businessName: draft?.business_name ?? "", businessCategory: draft?.business_category ?? "", contactPerson: draft?.contact_person ?? "",
    storeName: draft?.store_name ?? "", slug: draft?.slug ?? (draft?.store_name ? slugifyStoreName(draft.store_name) : ""), storeDescription: draft?.store_description ?? "",
    whatsappNumber: draft?.whatsapp_number ?? "", contactEmail: draft?.business_contact_email ?? email ?? "", contactPhone: draft?.business_contact_phone ?? "",
    productType: draft?.product_type ?? "physical", productName: draft?.product_name ?? "", productDescription: draft?.product_description ?? "", productPrice: draft?.product_price_paise !== undefined ? (draft.product_price_paise / 100).toFixed(2).replace(/\.00$/, "") : "",
    selectedPlanId: draft?.selected_plan_id ?? "quarterly", logoFile: null,
  };
}

export default function OnboardingForm() {
  const [state, setState] = useState<State>(emptyState);
  const [step, setStep] = useState(1);
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState<"idle" | "checking" | "available" | "taken" | "invalid">("idle");
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/onboarding/", { credentials: "same-origin" }).then(async (response) => {
      const data = await response.json().catch(() => ({}));
      if (!active) return;
      if (!response.ok) { setMessage({ type: "error", text: data.error?.message ?? "We could not load onboarding." }); setBusy(false); return; }
      if (data.store) { window.location.assign("/dashboard/"); return; }
      setState(fromDraft(data.draft, data.user?.email ?? null));
      if (data.draft?.slug) setSlugTouched(true);
      setStep(Math.min(5, Math.max(1, Number(data.draft?.current_step ?? 1))));
      setLoaded(true); setBusy(false);
    }).catch(() => { if (active) { setMessage({ type: "error", text: "We could not reach BEEVO. Refresh and try again." }); setBusy(false); } });
    return () => { active = false; };
  }, []);

  const progress = useMemo(() => Math.round((step / 5) * 100), [step]);
  function update(key: keyof State, value: string | File | null) { setState((current) => ({ ...current, [key]: value })); }

  async function checkSlug() {
    if (!state.slug) return;
    setSlugState("checking");
    try {
      const response = await fetch(`/api/onboarding/slug/?slug=${encodeURIComponent(state.slug)}`, { credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      setSlugState(response.ok && data.available ? "available" : response.ok ? "taken" : "invalid");
      if (!response.ok) setMessage({ type: "error", text: data.error?.message ?? "That store URL is not available." });
    } catch { setSlugState("idle"); }
  }

  function firstProduct() {
    if (!state.productName.trim()) return null;
    return { product_type: state.productType, name: state.productName, description: state.productDescription, price: state.productPrice };
  }

  async function save(nextStep: number, complete = false) {
    if (busy) return;
    setBusy(true); setMessage(null);
    const payload = {
      action: complete ? "complete" : "draft", currentStep: nextStep,
      businessName: state.businessName, businessCategory: state.businessCategory, contactPerson: state.contactPerson,
      storeName: state.storeName, slug: state.slug, storeDescription: state.storeDescription,
      whatsappNumber: state.whatsappNumber, contactEmail: state.contactEmail, contactPhone: state.contactPhone,
      firstProduct: firstProduct(), selectedPlanId: state.selectedPlanId,
    };
    try {
      const response = await fetch("/api/onboarding/", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(payload) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage({ type: "error", text: data.error?.message ?? "We could not save this step." }); if (data.error?.field === "slug") setSlugState("taken"); return; }
      if (!complete) { setStep(nextStep); setMessage({ type: "success", text: "Progress saved. You can safely come back later." }); return; }
      if (state.logoFile) {
        const logoForm = new FormData(); logoForm.set("file", state.logoFile);
        const logoResponse = await fetch("/api/onboarding/logo/", { method: "POST", credentials: "same-origin", body: logoForm });
        if (!logoResponse.ok) {
          const logoData = await logoResponse.json().catch(() => ({}));
          setMessage({ type: "error", text: logoData.error?.message ?? "Store created, but the logo could not be uploaded. Try again from this page." });
          return;
        }
      }
      window.location.assign(data.redirect ?? "/dashboard/");
    } catch { setMessage({ type: "error", text: "We could not reach BEEVO. Check your connection and try again." }); }
    finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !loaded) return;
    if (step === 5) { await save(5, true); return; }
    await save(step + 1);
  }

  if (!loaded && busy) return <div className="onboarding-loading" aria-live="polite"><span className="loading-dot" /> Loading your saved progress…</div>;

  return <div className="onboarding-shell">
    <div className="onboarding-head"><div><span className="eyebrow"><IconZap /> Store setup</span><h1 className="h-lg" style={{ marginTop: 16 }}>Let&apos;s build your store.</h1><p className="lead">A few details now. You can refine your catalogue after setup.</p></div><div className="onboarding-progress" aria-label={`Step ${step} of 5`}><strong>{progress}%</strong><span>complete</span><div className="progress-track"><i style={{ width: `${progress}%` }} /></div></div></div>
    <ol className="onboarding-steps" aria-label="Onboarding steps">
      {["Business", "Store", "Contact", "First product", "Plan"].map((label, index) => <li key={label} className={index + 1 === step ? "active" : index + 1 < step ? "done" : ""}><span>{index + 1 < step ? <IconCheck /> : index + 1}</span>{label}</li>)}
    </ol>
    <div className="onboarding-card card"><form className="form" onSubmit={submit}>
      {message && <div className={`form-message ${message.type}`} role={message.type === "error" ? "alert" : "status"}><span className="message-icon">{message.type === "success" ? <IconCheck /> : <IconShield />}</span><span>{message.text}</span></div>}
      {step === 1 && <fieldset><legend><IconStore /> Tell us about the business</legend><p className="fieldset-help">This helps shape your seller account and future storefront context.</p><label>Business name<input value={state.businessName} onChange={(e) => update("businessName", e.target.value)} required minLength={2} maxLength={120} autoComplete="organization" /></label><label>Business category<select value={state.businessCategory} onChange={(e) => update("businessCategory", e.target.value)} required><option value="">Choose a category</option><option>Clothing & fashion</option><option>Jewellery & accessories</option><option>Food & home kitchen</option><option>Beauty & wellness</option><option>Digital products</option><option>Handmade & crafts</option><option>Services</option><option>Other</option></select></label><label>Contact person<input value={state.contactPerson} onChange={(e) => update("contactPerson", e.target.value)} required minLength={2} maxLength={120} autoComplete="name" /></label></fieldset>}
      {step === 2 && <fieldset><legend><IconStore /> Set up your store</legend><p className="fieldset-help">Your store will be at <b>beevo.in/store/{state.slug || "your-name"}</b>. Keep it easy to say and share.</p><label>Store display name<input value={state.storeName} onChange={(e) => { update("storeName", e.target.value); if (!slugTouched) update("slug", slugifyStoreName(e.target.value)); }} required minLength={2} maxLength={120} /></label><label>Store URL<input value={state.slug} onChange={(e) => { setSlugTouched(true); update("slug", e.target.value.toLowerCase()); setSlugState("idle"); }} onBlur={checkSlug} required minLength={3} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-describedby="slug-help" />{slugState === "available" && <small className="field-success" id="slug-help"><IconCheck /> Available</small>}{slugState === "taken" && <small className="field-error" id="slug-help">That URL is already taken. Try another.</small>}{slugState === "checking" && <small className="field-help" id="slug-help">Checking availability…</small>}{slugState === "idle" && <small className="field-help" id="slug-help">Lowercase letters, numbers and single hyphens.</small>}</label><label>Store description <span className="optional">Optional</span><textarea value={state.storeDescription} onChange={(e) => update("storeDescription", e.target.value)} maxLength={1000} rows={4} placeholder="What do you sell?" /></label><label>Logo <span className="optional">Optional · uploaded when setup finishes · JPG, PNG or WebP, max 2 MB</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => update("logoFile", e.target.files?.[0] ?? null)} /></label></fieldset>}
      {step === 3 && <fieldset><legend><IconStore /> Where should orders reach you?</legend><p className="fieldset-help">Customers will review an order summary and press send in WhatsApp. BEEVO does not claim that opening WhatsApp means delivered or read.</p><label>WhatsApp number<input value={state.whatsappNumber} onChange={(e) => update("whatsappNumber", e.target.value)} required inputMode="tel" placeholder="10-digit Indian mobile number" autoComplete="tel" /></label><label>Business email <span className="optional">Optional</span><input value={state.contactEmail} onChange={(e) => update("contactEmail", e.target.value)} type="email" autoComplete="email" /></label><label>Business contact number <span className="optional">Optional</span><input value={state.contactPhone} onChange={(e) => update("contactPhone", e.target.value)} inputMode="tel" placeholder="Same as WhatsApp if blank" /></label></fieldset>}
      {step === 4 && <fieldset><legend><IconStore /> Add your first product <span className="optional">Optional</span></legend><p className="fieldset-help">You can skip this and add your full catalogue from the dashboard. Products start with a price variant.</p><label>Product type<select value={state.productType} onChange={(e) => update("productType", e.target.value)}><option value="physical">Physical product</option><option value="digital">Digital product</option><option value="hybrid">Hybrid product</option></select></label><label>Product name <span className="optional">Leave blank to skip</span><input value={state.productName} onChange={(e) => update("productName", e.target.value)} maxLength={120} /></label><label>Description <span className="optional">Optional</span><textarea value={state.productDescription} onChange={(e) => update("productDescription", e.target.value)} maxLength={1000} rows={4} /></label><label>Price in INR <span className="optional">Optional if skipping</span><input value={state.productPrice} onChange={(e) => update("productPrice", e.target.value)} inputMode="decimal" placeholder="e.g. 799" /></label></fieldset>}
      {step === 5 && <fieldset><legend><IconStore /> Choose your plan</legend><p className="fieldset-help">This records your intended plan. It does not activate a subscription or charge you. Payment activation is a separate, verified Razorpay flow for the BEEVO plan; this choice does not charge you.</p><div className="onboarding-plans">{PLANS.map((plan) => <label className={`onboarding-plan ${state.selectedPlanId === plan.id ? "selected" : ""}`} key={plan.id}><input type="radio" name="selectedPlanId" value={plan.id} checked={state.selectedPlanId === plan.id} onChange={() => update("selectedPlanId", plan.id)} /><span><b>{plan.name}</b><strong>{plan.priceLabel}</strong><small>{plan.per} · {plan.blurb}</small>{plan.badge && <em>{plan.badge}</em>}</span></label>)}</div></fieldset>}
      <div className="onboarding-actions"><button type="button" className="btn btn-ghost" onClick={() => { if (step > 1) setStep(step - 1); }} disabled={busy || step === 1}>Back</button><button className="btn btn-lime" type="submit" disabled={busy}>{busy ? "Saving…" : step === 5 ? "Finish store setup" : "Save and continue"} {!busy && <IconArrowRight />}</button></div>
    </form></div>
    <p className="onboarding-footnote"><IconShield /> Your progress is private to your account. You can safely leave and resume after signing in.</p>
  </div>;
}
