"use client";

import { FormEvent, useState } from "react";
import { IconCheck, IconShield } from "@/components/Icons";

export default function ContactForm({ recipient }: { recipient: string }) {
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    try {
      const response = await fetch("/api/contact/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(values),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage({ type: "error", text: data.error?.message ?? "We could not send your message." });
        return;
      }
      form.reset();
      setMessage({ type: "success", text: `Thanks — your message was saved and queued for ${recipient}.` });
    } catch {
      setMessage({ type: "error", text: "We could not reach BEEVO. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return <form className="form" onSubmit={submit} aria-label="Contact form">
    {message && <div className={`form-message ${message.type}`} role={message.type === "error" ? "alert" : "status"}><span className="message-icon">{message.type === "success" ? <IconCheck /> : <IconShield />}</span><span>{message.text}</span></div>}
    <label>Your name<input name="name" required minLength={2} maxLength={120} autoComplete="name" /></label>
    <label>Email<input name="email" type="email" required autoComplete="email" /></label>
    <label>Subject <span className="optional">Optional</span><input name="subject" maxLength={160} /></label>
    <label>Message<textarea name="message" rows={5} required minLength={10} maxLength={5000} /></label>
    <label className="contact-honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
    <p className="note">Your message is stored securely, then sent to {recipient} through a server-side email outbox. We do not collect payment for seller-customer orders.</p>
    <button className="btn btn-dark" type="submit" disabled={busy}>{busy ? "Saving…" : "Send message"}</button>
    <p style={{ fontSize: 13, color: "var(--muted)", display: "flex", gap: 6, alignItems: "center" }}><IconCheck width={14} height={14} /> No spam, no newsletters you did not ask for.</p>
  </form>;
}
