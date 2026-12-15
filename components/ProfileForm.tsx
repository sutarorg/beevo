"use client";

import { FormEvent, useState } from "react";
import { IconCheck, IconShield } from "@/components/Icons";

type Message = { type: "error" | "success"; text: string } | null;

export default function ProfileForm({ initialName, initialWhatsapp, initialAvatarUrl }: { initialName: string; initialWhatsapp: string; initialAvatarUrl?: string | null }) {
  const [name, setName] = useState(initialName);
  const [whatsapp, setWhatsapp] = useState(initialWhatsapp);
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl ?? null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const response = await fetch("/api/profile/", { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ fullName: name, whatsappNumber: whatsapp }) });
      const data = await response.json().catch(() => ({}));
      if (response.ok) window.dispatchEvent(new Event("beevo:identity-updated"));
      setMessage(response.ok ? { type: "success", text: "Profile updated." } : { type: "error", text: data.error?.message ?? "We could not update your profile." });
    } catch { setMessage({ type: "error", text: "We could not reach BEEVO. Try again." }); }
    finally { setBusy(false); }
  }

  async function uploadAvatar() {
    if (!avatarFile || busy) return;
    setBusy(true); setMessage(null);
    try {
      const form = new FormData(); form.set("file", avatarFile);
      const response = await fetch("/api/profile/avatar/", { method: "POST", credentials: "same-origin", body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) setMessage({ type: "error", text: data.error?.message ?? "We could not update your profile image." });
      else { setAvatarUrl(data.avatarUrl ?? null); setAvatarFailed(false); setAvatarFile(null); window.dispatchEvent(new Event("beevo:identity-updated")); setMessage({ type: "success", text: "Profile image updated." }); }
    } catch { setMessage({ type: "error", text: "We could not reach BEEVO. Try again." }); }
    finally { setBusy(false); }
  }

  async function removeAvatar() {
    if (busy) return;
    setBusy(true); setMessage(null);
    try {
      const response = await fetch("/api/profile/avatar/", { method: "DELETE", credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) setMessage({ type: "error", text: data.error?.message ?? "We could not remove your profile image." });
      else { setAvatarUrl(null); setAvatarFailed(false); setAvatarFile(null); window.dispatchEvent(new Event("beevo:identity-updated")); setMessage({ type: "success", text: "Profile image removed." }); }
    } catch { setMessage({ type: "error", text: "We could not reach BEEVO. Try again." }); }
    finally { setBusy(false); }
  }

  const fallbackInitial = (name.trim().slice(0, 1) || "S").toUpperCase();
  return <form className="form" onSubmit={submit}>
    <section className="profile-avatar-editor" aria-labelledby="profile-avatar-heading">
      <div className="profile-avatar-preview" aria-label={avatarUrl && !avatarFailed ? "Current profile image" : `Profile initials ${fallbackInitial}`}>
        {avatarUrl && !avatarFailed ? <img src={avatarUrl} alt="" onError={() => setAvatarFailed(true)} /> : fallbackInitial}
      </div>
      <div className="profile-avatar-copy"><strong id="profile-avatar-heading">Profile image</strong><p>Use a JPG, PNG or WebP image up to 4 MB. It stays private to your account.</p><input id="profile-avatar" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setAvatarFile(event.target.files?.[0] ?? null)} /><div className="profile-avatar-actions"><button className="btn btn-ghost" type="button" onClick={uploadAvatar} disabled={!avatarFile || busy}>{busy ? "Saving…" : "Upload image"}</button>{avatarUrl && <button className="text-button" type="button" onClick={removeAvatar} disabled={busy}>Remove</button>}</div></div>
    </section>
    <label>Full name<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} autoComplete="name" /></label>
    <label>WhatsApp number<input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} required inputMode="tel" autoComplete="tel" /></label>
    {message && <div className={`form-message ${message.type}`} role="status"><span className="message-icon">{message.type === "success" ? <IconCheck /> : <IconShield />}</span>{message.text}</div>}
    <button className="btn btn-dark" type="submit" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
  </form>;
}
