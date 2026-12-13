"use client";

import { FormEvent, useState } from "react";
import { IconCheck, IconShield } from "@/components/Icons";

export default function ProfileForm({ initialName, initialWhatsapp }: { initialName: string; initialWhatsapp: string }) {
  const [name, setName] = useState(initialName);
  const [whatsapp, setWhatsapp] = useState(initialWhatsapp);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setMessage(null);
    try {
      const response = await fetch("/api/profile/", { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ fullName: name, whatsappNumber: whatsapp }) });
      const data = await response.json().catch(() => ({}));
      setMessage(response.ok ? { type: "success", text: "Profile updated." } : { type: "error", text: data.error?.message ?? "We could not update your profile." });
    } catch { setMessage({ type: "error", text: "We could not reach BEEVO. Try again." }); }
    finally { setBusy(false); }
  }
  return <form className="form" onSubmit={submit}><label>Full name<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" /></label><label>WhatsApp number<input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} required inputMode="tel" autoComplete="tel" /></label>{message && <div className={`form-message ${message.type}`} role="status"><span className="message-icon">{message.type === "success" ? <IconCheck /> : <IconShield />}</span>{message.text}</div>}<button className="btn btn-dark" type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button></form>;
}
