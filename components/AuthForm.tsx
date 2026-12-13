"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { IconArrowRight, IconCheck, IconShield, IconZap } from "@/components/Icons";

export type AuthMode = "signup" | "login" | "forgot" | "reset";

type Props = { mode: AuthMode };

type ApiResult = { ok?: boolean; redirect?: string; error?: { message?: string; field?: string }; verificationRequired?: boolean };

async function postJson(url: string, payload: Record<string, unknown>): Promise<{ response: Response; data: ApiResult }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
  let data: ApiResult = {};
  try { data = await response.json(); } catch { data = {}; }
  return { response, data };
}

const copy: Record<AuthMode, { eyebrow: string; title: string; lead: string; button: string }> = {
  signup: { eyebrow: "Create your store", title: "Start your BEEVO store", lead: "Create your seller account, verify your email, then finish your store setup in a few focused steps.", button: "Create account" },
  login: { eyebrow: "Seller login", title: "Welcome back", lead: "Sign in to continue setting up your store or manage your catalogue.", button: "Login" },
  forgot: { eyebrow: "Password recovery", title: "Reset your password", lead: "Enter your account email and we will send a secure reset link if the account exists.", button: "Send reset link" },
  reset: { eyebrow: "Choose a new password", title: "Set a fresh password", lead: "Use a password you do not reuse elsewhere. This link expires for your security.", button: "Update password" },
};

export default function AuthForm({ mode }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const details = copy[mode];

  useEffect(() => {
    if (mode === "login" && new URLSearchParams(window.location.search).get("reset") === "success") {
      setMessage({ type: "success", text: "Your password was updated. Log in with the new password." });
    }
  }, [mode]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage(null); setFieldError(null);
    const form = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {};
    form.forEach((value, key) => { payload[key] = value; });
    if (mode === "login") payload.next = new URLSearchParams(window.location.search).get("next") ?? "/onboarding/";
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup/" : mode === "login" ? "/api/auth/login/" : mode === "forgot" ? "/api/auth/forgot-password/" : "/api/auth/reset-password/";
      const { response, data } = await postJson(endpoint, payload);
      if (!response.ok || !data.ok) {
        setFieldError(data.error?.field ?? null);
        setMessage({ type: "error", text: data.error?.message ?? "We could not complete that request. Try again." });
        return;
      }
      if (mode === "signup" && data.verificationRequired) {
        window.location.assign("/verify-email/");
        return;
      }
      if (mode === "forgot") {
        setMessage({ type: "success", text: "If an account uses that email, a reset link is on its way. Check your inbox and spam folder." });
        (event.currentTarget as HTMLFormElement).reset();
        return;
      }
      window.location.assign(data.redirect ?? (mode === "reset" ? "/login/?reset=success" : "/onboarding/"));
    } catch {
      setMessage({ type: "error", text: "We could not reach BEEVO. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-layout">
      <div className="auth-intro">
        <span className="eyebrow"><IconZap /> {details.eyebrow}</span>
        <h1 className="h-xl" style={{ marginTop: 18 }}>{details.title}</h1>
        <p className="lead">{details.lead}</p>
        <ul className="check auth-benefits">
          {mode === "signup" && <><li>Email verification protects your account.</li><li>Onboarding saves each step so you can resume.</li><li>One store per seller account in V1.</li></>}
          {mode === "login" && <><li>Your session refreshes securely through Supabase SSR.</li><li>Seller data is isolated with database RLS.</li><li>Forgot your password? Recovery is available below.</li></>}
          {mode === "forgot" && <><li>We never reveal whether an email is registered.</li><li>Reset links are single-purpose and time-limited.</li><li>Your store data stays untouched.</li></>}
          {mode === "reset" && <><li>Your old password stops working after the update.</li><li>You will sign in again after resetting.</li><li>Never share a reset link.</li></>}
        </ul>
      </div>
      <div className="auth-card card">
        <form className="form" onSubmit={submit} noValidate aria-label={details.title}>
          {mode === "signup" && <>
            <label>Full name<input name="fullName" required minLength={2} maxLength={120} autoComplete="name" aria-invalid={fieldError === "fullName"} /></label>
            <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email" aria-invalid={fieldError === "email"} /></label>
            <label>WhatsApp number<input name="whatsappNumber" required inputMode="tel" placeholder="10-digit Indian mobile number" autoComplete="tel" aria-invalid={fieldError === "whatsappNumber"} /></label>
          </>}
          {(mode === "login" || mode === "forgot") && <label>Email<input name="email" type="email" required maxLength={254} autoComplete="email" aria-invalid={fieldError === "email"} /></label>}
          {(mode === "signup" || mode === "login" || mode === "reset") && <>
            <label>Password<div className="password-wrap"><input name="password" type={showPassword ? "text" : "password"} required minLength={8} maxLength={72} autoComplete={mode === "login" ? "current-password" : "new-password"} aria-invalid={fieldError === "password"} /><button type="button" className="password-toggle" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button></div></label>
            {(mode === "signup" || mode === "reset") && <label>Confirm password<input name="passwordConfirmation" type={showPassword ? "text" : "password"} required minLength={8} maxLength={72} autoComplete="new-password" aria-invalid={fieldError === "passwordConfirmation"} /></label>}
          </>}
          {message && <div className={`form-message ${message.type}`} role="alert"><span className="message-icon">{message.type === "success" ? <IconCheck /> : <IconShield />}</span><span>{message.text}</span></div>}
          <button className={`btn ${mode === "signup" || mode === "forgot" ? "btn-lime" : "btn-dark"}`} type="submit" disabled={busy} aria-busy={busy}>{busy ? "Working…" : details.button} {!busy && <IconArrowRight />}</button>
          <p className="form-small">
            {mode === "signup" && <>Already have an account? <Link href="/login/">Login</Link></>}
            {mode === "login" && <><Link href="/forgot-password/">Forgot your password?</Link><br />No account yet? <Link href="/signup/">Create your store</Link></>}
            {mode === "forgot" && <>Remembered it? <Link href="/login/">Back to login</Link></>}
            {mode === "reset" && <>Back to <Link href="/login/">login</Link></>}
          </p>
        </form>
      </div>
    </div>
  );
}
