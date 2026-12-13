"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { IconArrowRight, IconCheck, IconShield, IconZap } from "@/components/Icons";

export default function VerificationPanel() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const error = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("error") : null;
  const callbackMessage = error === "invalid_or_expired" ? "That verification link is invalid or expired. Request a fresh one below." : error === "missing_code" ? "The verification link was incomplete. Request a fresh one below." : error === "auth_not_configured" ? "Authentication is not configured on this environment yet." : null;

  async function resend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const response = await fetch("/api/auth/resend-verification/", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ email }) });
      const data = await response.json().catch(() => ({}));
      setMessage(response.ok ? { type: "success", text: "If that account needs verification, a new email is on its way." } : { type: "error", text: data.error?.message ?? "We could not resend the email." });
    } catch { setMessage({ type: "error", text: "We could not reach BEEVO. Check your connection and try again." }); }
    finally { setBusy(false); }
  }

  return <div className="auth-layout verification-layout">
    <div className="auth-intro"><span className="eyebrow"><IconZap /> Email verification</span><h1 className="h-xl" style={{ marginTop: 18 }}>Check your inbox.</h1><p className="lead">We sent a verification link to the email you used for BEEVO. Open it in this browser to continue to onboarding.</p><ul className="check auth-benefits"><li>Verification protects your seller account.</li><li>Your onboarding progress can be resumed after you sign in.</li><li>Never share a verification link with anyone else.</li></ul></div>
    <div className="auth-card card"><div className="verification-icon"><IconCheck /></div><h2 className="h-md">Did not receive it?</h2>{callbackMessage && <div className="form-message error" role="alert"><span className="message-icon"><IconShield /></span><span>{callbackMessage}</span></div>}<p className="lead" style={{ fontSize: 14 }}>Check spam or resend the email. For your privacy, the result is intentionally generic.</p><form className="form" onSubmit={resend}><label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>{message && <div className={`form-message ${message.type}`} role="status"><span className="message-icon">{message.type === "success" ? <IconCheck /> : <IconShield />}</span><span>{message.text}</span></div>}<button className="btn btn-lime" type="submit" disabled={busy}>{busy ? "Sending…" : "Resend verification"} {!busy && <IconArrowRight />}</button><p className="form-small"><Link href="/login/">Back to login</Link> · <Link href="/signup/">Create another account</Link></p></form></div>
  </div>;
}
