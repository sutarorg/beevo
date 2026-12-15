"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { IconArrowRight, IconCheck, IconShield } from "@/components/Icons";

export default function AdminLoginForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login/", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: form.get("email"), password: form.get("password"), next: "/admin/" }),
      });
      const data = await response.json().catch(() => ({})) as { redirect?: string; error?: { message?: string } };
      if (!response.ok) {
        setMessage(data.error?.message ?? "Email or password is incorrect.");
        return;
      }
      window.location.assign(data.redirect ?? "/admin/");
    } catch {
      setMessage("We could not reach BEEVO. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="auth-layout admin-login-layout">
    <div className="auth-intro">
      <span className="eyebrow"><IconShield /> Restricted operations</span>
      <h1 className="h-xl" style={{ marginTop: 18 }}>BEEVO admin login</h1>
      <p className="lead">This is a separate operator entry point. A successful password check never grants admin access by itself; the server verifies email confirmation and the database-backed administrator registry.</p>
      <ul className="check auth-benefits">
        <li>Registry membership and enabled state are checked server-side.</li>
        <li>Seller sessions and admin sessions are never impersonated.</li>
        <li>Subscription interventions use the restricted audited RPC path.</li>
      </ul>
    </div>
    <div className="auth-card card">
      <form className="form" onSubmit={submit} noValidate aria-label="BEEVO admin login">
        <label>Admin email<input name="email" type="email" required maxLength={254} autoComplete="username" /></label>
        <label>Password<input name="password" type="password" required minLength={8} maxLength={72} autoComplete="current-password" /></label>
        {message && <div className="form-message error" role="alert"><IconShield /> <span>{message}</span></div>}
        <button className="btn btn-dark" type="submit" disabled={busy} aria-busy={busy}>{busy ? "Checking secure access…" : "Continue to admin console"} {!busy && <IconArrowRight />}</button>
        <p className="form-small"><IconCheck /> Not an operator? <Link href="/login/">Go to seller login</Link></p>
      </form>
    </div>
  </div>;
}
