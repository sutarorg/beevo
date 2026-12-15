"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PLANS } from "@/lib/site";
import { normalizeIndianPhone, rupeesToPaise, slugifyStoreName, validateEmail, validateStoreSlug } from "@/lib/validation";
import { IconArrowRight, IconCheck, IconShield, IconStore, IconZap } from "@/components/Icons";
import { PaymentStatusMessage, SubscriptionPlanPicker } from "@/components/SubscriptionPurchase";

type Draft = {
  business_name?: string | null;
  business_category?: string | null;
  contact_person?: string | null;
  store_name?: string | null;
  slug?: string | null;
  store_description?: string | null;
  whatsapp_number?: string | null;
  business_contact_email?: string | null;
  business_contact_phone?: string | null;
  product_type?: "physical" | "digital" | "hybrid" | null;
  product_name?: string | null;
  product_description?: string | null;
  product_price_paise?: number | null;
  selected_plan_id?: string | null;
  current_step?: number | null;
};

type State = {
  businessName: string;
  businessCategory: string;
  contactPerson: string;
  storeName: string;
  slug: string;
  storeDescription: string;
  whatsappNumber: string;
  contactEmail: string;
  contactPhone: string;
  productType: "physical" | "digital" | "hybrid";
  productName: string;
  productDescription: string;
  productPrice: string;
  selectedPlanId: string;
  logoFile: File | null;
};

type FieldName = keyof State;
type FieldErrors = Partial<Record<FieldName, string>>;
type LoadStatus = "loading" | "ready" | "error";
type SlugStatus = "idle" | "checking" | "available" | "taken" | "invalid" | "network-error";

type ApiError = { message?: string; request_id?: string; field?: string };
type ExistingStore = { id: string; name?: string | null; slug?: string | null; selected_plan_id?: string | null; lifecycle_status?: string | null; is_published?: boolean };
type OnboardingSubscription = { id: string; plan_id: string; status: string; current_period_end?: string | null };

function safeReturnPath(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/dashboard/";
}

const emptyState: State = {
  businessName: "",
  businessCategory: "",
  contactPerson: "",
  storeName: "",
  slug: "",
  storeDescription: "",
  whatsappNumber: "",
  contactEmail: "",
  contactPhone: "",
  productType: "physical",
  productName: "",
  productDescription: "",
  productPrice: "",
  selectedPlanId: "quarterly",
  logoFile: null,
};

function fromDraft(draft: Draft | null, email: string | null): State {
  const contactEmail = draft && Object.prototype.hasOwnProperty.call(draft, "business_contact_email")
    ? draft.business_contact_email ?? ""
    : email ?? "";
  return {
    businessName: draft?.business_name ?? "",
    businessCategory: draft?.business_category ?? "",
    contactPerson: draft?.contact_person ?? "",
    storeName: draft?.store_name ?? "",
    slug: draft?.slug ?? (draft?.store_name ? slugifyStoreName(draft.store_name) : ""),
    storeDescription: draft?.store_description ?? "",
    whatsappNumber: draft?.whatsapp_number ?? "",
    contactEmail,
    contactPhone: draft?.business_contact_phone ?? "",
    productType: draft?.product_type ?? "physical",
    productName: draft?.product_name ?? "",
    productDescription: draft?.product_description ?? "",
    productPrice: draft?.product_price_paise !== undefined && draft?.product_price_paise !== null
      ? (draft.product_price_paise / 100).toFixed(2).replace(/\.00$/, "")
      : "",
    selectedPlanId: draft?.selected_plan_id ?? "quarterly",
    logoFile: null,
  };
}

function errorMessage(data: { error?: ApiError }, fallback: string) {
  const message = data.error?.message ?? fallback;
  return data.error?.request_id ? `${message} Reference: ${data.error.request_id}` : message;
}

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null;
  return <small className="field-error" id={id} role="alert">{children}</small>;
}

export default function OnboardingForm() {
  const [state, setState] = useState<State>(emptyState);
  const [step, setStep] = useState(1);
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugStatus, setSlugStatus] = useState<SlugStatus>("idle");
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [existingStore, setExistingStore] = useState<ExistingStore | null>(null);
  const [subscription, setSubscription] = useState<OnboardingSubscription | null>(null);
  const [paymentRequired, setPaymentRequired] = useState(false);
  const [paymentResult, setPaymentResult] = useState<string | undefined>(undefined);
  const [returnPath, setReturnPath] = useState("/dashboard/");
  const loadSequence = useRef(0);
  const loadAbort = useRef<AbortController | null>(null);
  const saveInFlight = useRef(false);
  const slugSequence = useRef(0);

  const loadDraft = useCallback(async () => {
    const sequence = ++loadSequence.current;
    loadAbort.current?.abort();
    const controller = new AbortController();
    loadAbort.current = controller;
    setStatus("loading");
    setLoadError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/onboarding/", { credentials: "same-origin", signal: controller.signal });
      const data = await response.json().catch(() => ({})) as { draft?: Draft | null; store?: ExistingStore | null; subscription?: OnboardingSubscription | null; paymentRequired?: boolean; user?: { email?: string | null }; error?: ApiError };
      if (sequence !== loadSequence.current) return;
      if (!response.ok) {
        setStatus("error");
        setLoadError(errorMessage(data, "We could not load your saved onboarding progress."));
        return;
      }
      const query = new URLSearchParams(window.location.search);
      const nextPath = safeReturnPath(query.get("next"));
      setReturnPath(nextPath);
      if (data.store) {
        setExistingStore(data.store);
        setSubscription(data.subscription ?? null);
        setPaymentRequired(Boolean(data.paymentRequired));
        if (!data.paymentRequired) {
          window.location.assign(nextPath);
          return;
        }
      } else {
        setExistingStore(null);
        setSubscription(null);
        setPaymentRequired(false);
      }
      setPaymentResult(query.get("result") ?? undefined);
      setState(fromDraft(data.draft ?? null, data.user?.email ?? null));
      setSlugTouched(Boolean(data.draft?.slug));
      setSlugStatus(data.draft?.slug ? "idle" : "idle");
      setStep(Math.min(5, Math.max(1, Number(data.draft?.current_step ?? 1))));
      setFieldErrors({});
      setStatus("ready");
    } catch (error) {
      if (sequence !== loadSequence.current || (error instanceof DOMException && error.name === "AbortError")) return;
      setStatus("error");
      setLoadError("We could not reach BEEVO. Check your connection and try again.");
    }
  }, []);

  useEffect(() => {
    void loadDraft();
    return () => {
      loadSequence.current += 1;
      loadAbort.current?.abort();
    };
  }, [loadDraft]);

  const progress = useMemo(() => Math.round((step / 5) * 100), [step]);

  function update<K extends FieldName>(key: K, value: State[K]) {
    setState((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
    setMessage(null);
  }

  function setErrors(errors: FieldErrors) {
    setFieldErrors(errors);
    setMessage(null);
  }

  function validateStep(stepToValidate: number, values = state): FieldErrors {
    const errors: FieldErrors = {};
    if (stepToValidate === 1) {
      if (values.businessName.trim().length < 2 || values.businessName.trim().length > 120) errors.businessName = "Enter a business name between 2 and 120 characters.";
      if (!values.businessCategory.trim()) errors.businessCategory = "Choose a business category.";
      if (values.contactPerson.trim().length < 2 || values.contactPerson.trim().length > 120) errors.contactPerson = "Enter the contact person’s name.";
    }
    if (stepToValidate === 2) {
      if (values.storeName.trim().length < 2 || values.storeName.trim().length > 120) errors.storeName = "Enter a store display name.";
      try {
        validateStoreSlug(values.slug);
      } catch {
        errors.slug = "Use lowercase letters, numbers and single hyphens for your store URL.";
      }
    }
    if (stepToValidate === 3) {
      try {
        normalizeIndianPhone(values.whatsappNumber);
      } catch {
        errors.whatsappNumber = "Enter a valid Indian WhatsApp mobile number.";
      }
      if (values.contactEmail.trim()) {
        try {
          validateEmail(values.contactEmail);
        } catch {
          errors.contactEmail = "Enter a valid business email address.";
        }
      }
      if (values.contactPhone.trim()) {
        try {
          normalizeIndianPhone(values.contactPhone, "Business contact number");
        } catch {
          errors.contactPhone = "Enter a valid Indian mobile number or leave this blank.";
        }
      }
    }
    if (stepToValidate === 4) {
      const hasName = values.productName.trim().length > 0;
      const hasOtherProductValue = values.productDescription.trim().length > 0 || values.productPrice.trim().length > 0;
      if (!hasName && hasOtherProductValue) errors.productName = "Add a product name or clear the product details to skip.";
      if (hasName) {
        if (values.productName.trim().length < 2 || values.productName.trim().length > 120) errors.productName = "Product name must be between 2 and 120 characters.";
        if (!values.productPrice.trim()) errors.productPrice = "Price is required when you add a product.";
        else {
          try {
            rupeesToPaise(values.productPrice);
          } catch {
            errors.productPrice = "Enter a valid price in INR, up to two decimal places.";
          }
        }
        if (values.productDescription.length > 1000) errors.productDescription = "Description must be 1,000 characters or fewer.";
      }
    }
    if (stepToValidate === 5 && !PLANS.some((plan) => plan.id === values.selectedPlanId)) {
      errors.selectedPlanId = "Choose one of the three BEEVO plans.";
    }
    return errors;
  }

  async function checkSlug(value = state.slug) {
    const sequence = ++slugSequence.current;
    if (!value.trim()) {
      setSlugStatus("invalid");
      return false;
    }
    setSlugStatus("checking");
    try {
      const response = await fetch(`/api/onboarding/slug/?slug=${encodeURIComponent(value)}`, { credentials: "same-origin" });
      const data = await response.json().catch(() => ({})) as { available?: boolean; error?: ApiError };
      if (sequence !== slugSequence.current) return false;
      if (!response.ok) {
        setSlugStatus(data.error?.field === "slug" ? "invalid" : "network-error");
        setFieldErrors((current) => ({ ...current, slug: errorMessage(data, "We could not check that store URL. Try again.") }));
        return false;
      }
      const nextStatus = data.available ? "available" : "taken";
      setSlugStatus(nextStatus);
      if (nextStatus === "taken") setFieldErrors((current) => ({ ...current, slug: "That store URL is already taken. Try another." }));
      else setFieldErrors((current) => ({ ...current, slug: undefined }));
      return nextStatus === "available";
    } catch {
      if (sequence !== slugSequence.current) return false;
      setSlugStatus("network-error");
      setFieldErrors((current) => ({ ...current, slug: "We could not check that store URL. Check your connection and try again." }));
      return false;
    }
  }

  function firstProduct() {
    if (!state.productName.trim()) return null;
    return {
      product_type: state.productType,
      name: state.productName,
      description: state.productDescription,
      price: state.productPrice,
    };
  }

  async function save(nextStep: number, complete = false) {
    if (saveInFlight.current || status !== "ready") return;
    saveInFlight.current = true;
    setSaving(true);
    setMessage(null);
    const payload = {
      action: complete ? "complete" : "draft",
      currentStep: nextStep,
      businessName: state.businessName,
      businessCategory: state.businessCategory,
      contactPerson: state.contactPerson,
      storeName: state.storeName,
      slug: state.slug,
      storeDescription: state.storeDescription,
      whatsappNumber: state.whatsappNumber,
      contactEmail: state.contactEmail,
      contactPhone: state.contactPhone,
      firstProduct: firstProduct(),
      selectedPlanId: state.selectedPlanId,
    };
    try {
      const response = await fetch("/api/onboarding/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({})) as { redirect?: string; paymentRequired?: boolean; existing?: boolean; store?: ExistingStore; subscription?: OnboardingSubscription | null; error?: ApiError };
      if (!response.ok) {
        if (data.error?.field === "slug") setSlugStatus("taken");
        setMessage({ type: "error", text: errorMessage(data, "We could not save this step. Try again.") });
        return;
      }
      if (!complete) {
        setStep(nextStep);
        setMessage({ type: "success", text: "Progress saved. You can safely come back later." });
        return;
      }
      if (data.paymentRequired) {
        setExistingStore(data.store ?? null);
        setSubscription(data.subscription ?? null);
        setPaymentRequired(true);
      }
      if (state.logoFile) {
        const logoForm = new FormData();
        logoForm.set("file", state.logoFile);
        const logoResponse = await fetch("/api/onboarding/logo/", { method: "POST", credentials: "same-origin", body: logoForm });
        if (!logoResponse.ok) {
          const logoData = await logoResponse.json().catch(() => ({})) as { error?: ApiError };
          setMessage({ type: "error", text: errorMessage(logoData, "Your store was created, but the logo could not be uploaded. Try finishing again to retry the upload.") });
          return;
        }
      }
      if (data.paymentRequired) {
        setStep(5);
        setMessage({ type: "success", text: "Your store is reserved. Complete the secure first payment below to activate seller access." });
        return;
      }
      window.location.assign(data.redirect ?? "/dashboard/");
    } catch {
      setMessage({ type: "error", text: "We could not reach BEEVO. Check your connection and try again." });
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || status !== "ready") return;

    const currentErrors = validateStep(step);
    if (Object.keys(currentErrors).length > 0) {
      setErrors(currentErrors);
      return;
    }
    if (step === 2 && !(await checkSlug())) return;

    if (step === 5) {
      const allErrors: FieldErrors = {};
      for (const stepToValidate of [1, 2, 3, 4, 5]) Object.assign(allErrors, validateStep(stepToValidate));
      if (Object.keys(allErrors).length > 0) {
        const firstInvalidStep = [1, 2, 3, 4, 5].find((stepToValidate) => Object.keys(validateStep(stepToValidate)).length > 0) ?? 5;
        setStep(firstInvalidStep);
        setErrors(allErrors);
        return;
      }
      await save(5, true);
      return;
    }
    await save(step + 1);
  }

  if (status === "loading") {
    return <div className="onboarding-loading" aria-live="polite"><span className="loading-dot" /> Loading your saved progress…</div>;
  }

  if (status === "error") {
    return <div className="onboarding-load-error form-message error" role="alert"><span className="message-icon"><IconShield /></span><span><strong>We could not load your saved onboarding progress.</strong><br />{loadError ?? "Refresh and try again. Your saved draft has not been changed."}<button type="button" className="btn btn-ghost" onClick={() => void loadDraft()}>Retry</button></span></div>;
  }

  if (paymentRequired) {
    return <div className="onboarding-shell onboarding-payment-shell">
      <div className="onboarding-head"><div><span className="eyebrow"><IconShield /> Secure activation</span><h1 className="h-lg" style={{ marginTop: 16 }}>Your store is reserved.</h1><p className="lead">{existingStore?.name ? `${existingStore.name} is ready for activation.` : "Your store details are saved."} Complete one manual BEEVO subscription payment to unlock the seller dashboard.</p></div><div className="onboarding-progress"><strong>100%</strong><span>setup saved</span><div className="progress-track"><i style={{ width: "100%" }} /></div></div></div>
      <div className="onboarding-steps" aria-label="Onboarding steps"><span className="onboarding-payment-step"><IconCheck /> Store details saved</span><span className="onboarding-payment-step is-current"><IconShield /> Payment verification</span></div>
      <div className="card onboarding-payment-card">
        <PaymentStatusMessage result={paymentResult} />
        <div className="onboarding-payment-copy"><span className="overview-card-label">No free plan or trial</span><h2 className="h-md">Choose a fixed paid term</h2><p>Razorpay is used only for the BEEVO merchant subscription. The server checks the plan, amount, currency, signature and provider payment before activating access.</p>{subscription?.status === "expired" && <p className="note">Your previous subscription has expired. Renewing preserves your catalogue and does not republish a store that you intentionally paused.</p>}</div>
        <SubscriptionPlanPicker redirectTo={`/onboarding/?next=${encodeURIComponent(returnPath)}`} />
        <div className="onboarding-payment-actions"><button className="btn btn-ghost" type="button" onClick={() => void loadDraft()}>Refresh payment status</button><span><IconShield /> You cannot enter the dashboard until verification succeeds.</span></div>
      </div>
    </div>;
  }

  return <div className="onboarding-shell">
    <div className="onboarding-head">
      <div><span className="eyebrow"><IconZap /> Store setup</span><h1 className="h-lg" style={{ marginTop: 16 }}>Let&apos;s build your store.</h1><p className="lead">A few details now. You can refine your catalogue after setup.</p></div>
      <div className="onboarding-progress" aria-label={`Step ${step} of 5`}><strong>{progress}%</strong><span>complete</span><div className="progress-track"><i style={{ width: `${progress}%` }} /></div></div>
    </div>
    <ol className="onboarding-steps" aria-label="Onboarding steps">
      {["Business", "Store", "Contact", "First product", "Plan"].map((label, index) => <li key={label} className={index + 1 === step ? "active" : index + 1 < step ? "done" : ""}><span>{index + 1 < step ? <IconCheck /> : index + 1}</span>{label}</li>)}
    </ol>
    <div className="onboarding-card card"><form className="form" onSubmit={submit} noValidate>
      {message && <div className={`form-message ${message.type}`} role={message.type === "error" ? "alert" : "status"}><span className="message-icon">{message.type === "success" ? <IconCheck /> : <IconShield />}</span><span>{message.text}</span></div>}

      {step === 1 && <fieldset>
        <legend><IconStore /> Tell us about the business</legend><p className="fieldset-help">This helps shape your seller account and future storefront context.</p>
        <label>Business name<input value={state.businessName} onChange={(event) => update("businessName", event.target.value)} required minLength={2} maxLength={120} autoComplete="organization" aria-invalid={Boolean(fieldErrors.businessName)} aria-describedby="business-name-error" /> <FieldError id="business-name-error">{fieldErrors.businessName}</FieldError></label>
        <label>Business category<select value={state.businessCategory} onChange={(event) => update("businessCategory", event.target.value)} required aria-invalid={Boolean(fieldErrors.businessCategory)} aria-describedby="business-category-error"><option value="">Choose a category</option><option>Clothing &amp; fashion</option><option>Jewellery &amp; accessories</option><option>Food &amp; home kitchen</option><option>Beauty &amp; wellness</option><option>Digital products</option><option>Handmade &amp; crafts</option><option>Services</option><option>Other</option></select><FieldError id="business-category-error">{fieldErrors.businessCategory}</FieldError></label>
        <label>Contact person<input value={state.contactPerson} onChange={(event) => update("contactPerson", event.target.value)} required minLength={2} maxLength={120} autoComplete="name" aria-invalid={Boolean(fieldErrors.contactPerson)} aria-describedby="contact-person-error" /><FieldError id="contact-person-error">{fieldErrors.contactPerson}</FieldError></label>
      </fieldset>}

      {step === 2 && <fieldset>
        <legend><IconStore /> Set up your store</legend><p className="fieldset-help">Your store will be at <b>beevo.in/store/{state.slug || "your-name"}</b>. Keep it easy to say and share.</p>
        <label>Store display name<input value={state.storeName} onChange={(event) => { const value = event.target.value; update("storeName", value); if (!slugTouched) update("slug", slugifyStoreName(value)); }} required minLength={2} maxLength={120} aria-invalid={Boolean(fieldErrors.storeName)} aria-describedby="store-name-error" /><FieldError id="store-name-error">{fieldErrors.storeName}</FieldError></label>
        <label>Store URL<input value={state.slug} onChange={(event) => { setSlugTouched(true); update("slug", event.target.value.toLowerCase()); setSlugStatus("idle"); }} onBlur={() => void checkSlug()} required minLength={3} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-describedby="slug-help slug-error" aria-invalid={Boolean(fieldErrors.slug)} />{slugStatus === "available" && <small className="field-success" id="slug-help"><IconCheck /> Available</small>}{slugStatus === "taken" && <small className="field-error" id="slug-help">That URL is already taken. Try another.</small>}{slugStatus === "checking" && <small className="field-help" id="slug-help">Checking availability…</small>}{slugStatus === "network-error" && <small className="field-error" id="slug-help">Could not check availability. Try again.</small>}{slugStatus === "idle" && <small className="field-help" id="slug-help">Lowercase letters, numbers and single hyphens.</small>}<FieldError id="slug-error">{fieldErrors.slug}</FieldError></label>
        <label>Store description <span className="optional">Optional</span><textarea value={state.storeDescription} onChange={(event) => update("storeDescription", event.target.value)} maxLength={1000} rows={4} placeholder="What do you sell?" aria-invalid={Boolean(fieldErrors.storeDescription)} aria-describedby="store-description-error" /><FieldError id="store-description-error">{fieldErrors.storeDescription}</FieldError></label>
        <label>Logo <span className="optional">Optional · uploaded when setup finishes · JPG, PNG or WebP, max 2 MB</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => update("logoFile", event.target.files?.[0] ?? null)} /></label>
      </fieldset>}

      {step === 3 && <fieldset>
        <legend><IconStore /> Where should orders reach you?</legend><p className="fieldset-help">Customers will review an order summary and press send in WhatsApp. BEEVO does not claim that opening WhatsApp means delivered or read.</p>
        <label>WhatsApp number<input value={state.whatsappNumber} onChange={(event) => update("whatsappNumber", event.target.value)} required inputMode="tel" placeholder="10-digit Indian mobile number" autoComplete="tel" aria-invalid={Boolean(fieldErrors.whatsappNumber)} aria-describedby="whatsapp-error" /><FieldError id="whatsapp-error">{fieldErrors.whatsappNumber}</FieldError></label>
        <label>Business email <span className="optional">Optional</span><input value={state.contactEmail} onChange={(event) => update("contactEmail", event.target.value)} type="email" autoComplete="email" aria-invalid={Boolean(fieldErrors.contactEmail)} aria-describedby="contact-email-error" /><FieldError id="contact-email-error">{fieldErrors.contactEmail}</FieldError></label>
        <label>Business contact number <span className="optional">Optional</span><input value={state.contactPhone} onChange={(event) => update("contactPhone", event.target.value)} inputMode="tel" placeholder="Optional business contact number" aria-invalid={Boolean(fieldErrors.contactPhone)} aria-describedby="contact-phone-error" /><FieldError id="contact-phone-error">{fieldErrors.contactPhone}</FieldError></label>
      </fieldset>}

      {step === 4 && <fieldset>
        <legend><IconStore /> Add your first product <span className="optional">Optional</span></legend><p className="fieldset-help">You can skip this and add your full catalogue from the dashboard. If you add a product, its INR price is required.</p>
        <label>Product type<select value={state.productType} onChange={(event) => update("productType", event.target.value as State["productType"])}><option value="physical">Physical product</option><option value="digital">Digital product</option><option value="hybrid">Hybrid product</option></select></label>
        <label>Product name <span className="optional">Leave blank to skip</span><input value={state.productName} onChange={(event) => update("productName", event.target.value)} maxLength={120} aria-invalid={Boolean(fieldErrors.productName)} aria-describedby="product-name-error" /><FieldError id="product-name-error">{fieldErrors.productName}</FieldError></label>
        <label>Description <span className="optional">Optional</span><textarea value={state.productDescription} onChange={(event) => update("productDescription", event.target.value)} maxLength={1000} rows={4} aria-invalid={Boolean(fieldErrors.productDescription)} aria-describedby="product-description-error" /><FieldError id="product-description-error">{fieldErrors.productDescription}</FieldError></label>
        <label>Price in INR <span className="optional">Required when adding a product · leave blank to skip</span><input value={state.productPrice} onChange={(event) => update("productPrice", event.target.value)} inputMode="decimal" placeholder="e.g. 799" aria-invalid={Boolean(fieldErrors.productPrice)} aria-describedby="product-price-error" /><FieldError id="product-price-error">{fieldErrors.productPrice}</FieldError></label>
      </fieldset>}

      {step === 5 && <fieldset>
        <legend><IconStore /> Choose your plan</legend><p className="fieldset-help">This records your intended plan. It does not activate a subscription or charge you. Payment activation is a separate, verified Razorpay flow for the BEEVO plan; this choice does not charge you.</p>
        <div className="onboarding-plans" aria-describedby="plan-error">{PLANS.map((plan) => <label className={`onboarding-plan ${state.selectedPlanId === plan.id ? "selected" : ""}`} key={plan.id}><input type="radio" name="selectedPlanId" value={plan.id} checked={state.selectedPlanId === plan.id} onChange={() => update("selectedPlanId", plan.id)} /><span><b>{plan.name}</b><strong>{plan.priceLabel}</strong><small>{plan.per} · {plan.blurb}</small>{plan.badge && <em>{plan.badge}</em>}</span></label>)}</div><FieldError id="plan-error">{fieldErrors.selectedPlanId}</FieldError>
      </fieldset>}

      <div className="onboarding-actions"><button type="button" className="btn btn-ghost" onClick={() => { if (step > 1 && !saving) { setStep(step - 1); setMessage(null); setFieldErrors({}); } }} disabled={saving || step === 1}>Back</button><button className="btn btn-lime" type="submit" disabled={saving}>{saving ? "Saving…" : step === 5 ? "Finish store setup" : "Save and continue"} {!saving && <IconArrowRight />}</button></div>
    </form></div>
    <p className="onboarding-footnote"><IconShield /> Your progress is private to your account. You can safely leave and resume after signing in.</p>
  </div>;
}
