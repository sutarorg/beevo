"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconArrowRight } from "@/components/Icons";

export default function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/auth/logout/", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (response.ok) router.replace(data.redirect ?? "/login/");
      else setBusy(false);
    } catch { setBusy(false); }
  }
  return <button className="btn btn-ghost" type="button" onClick={logout} disabled={busy}>{busy ? "Logging out…" : "Log out"} {!busy && <IconArrowRight />}</button>;
}
