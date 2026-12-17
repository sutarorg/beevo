"use client";

import Link from "next/link";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { IconArrowRight, IconCheck, IconLoader, IconSearch, IconShield } from "@/components/Icons";

export type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

export function PageHeader({ eyebrow, title, description, icon: Icon, actions, children }: { eyebrow?: string; title: string; description?: string; icon?: IconComponent; actions?: ReactNode; children?: ReactNode }) {
  return <div className="dashboard-page-header">
    <div className="dashboard-page-heading">
      {eyebrow && <span className="dashboard-eyebrow">{Icon && <Icon />} {eyebrow}</span>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
      {children}
    </div>
    {actions && <div className="dashboard-page-actions">{actions}</div>}
  </div>;
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const safe = status.toLowerCase().replaceAll("_", "-");
  return <span className={`dashboard-status dashboard-status-${safe}`}><i aria-hidden="true" />{label ?? status.replaceAll("_", " ")}</span>;
}

export function EmptyState({ icon: Icon, title, detail, action }: { icon?: IconComponent; title: string; detail?: string; action?: ReactNode }) {
  return <div className="dashboard-empty" role="status">{Icon && <span className="dashboard-empty-icon"><Icon /></span>}<h2>{title}</h2>{detail && <p>{detail}</p>}{action}</div>;
}

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return <div className="dashboard-loading" role="status" aria-live="polite"><IconLoader /> <span>{label}…</span></div>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="dashboard-error" role="alert"><IconShield /><span>{message}</span>{onRetry && <button type="button" className="dashboard-inline-action" onClick={onRetry}>Try again</button>}</div>;
}

export function SuccessState({ message }: { message: string }) {
  return <div className="dashboard-success" role="status"><IconCheck /><span>{message}</span></div>;
}

export function SearchBox({ value, onChange, placeholder, label = "Search" }: { value: string; onChange: (value: string) => void; placeholder: string; label?: string }) {
  return <label className="dashboard-search"><IconSearch /><span className="sr-only">{label}</span><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete="off" /></label>;
}

export function Currency({ paise, unavailable = "Unavailable" }: { paise: number | null | undefined; unavailable?: string }) {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) return <span>{unavailable}</span>;
  return <span>₹{(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>;
}

export function ShortcutLink({ href, label, detail, icon: Icon }: { href: string; label: string; detail?: string; icon?: IconComponent }) {
  return <Link className="dashboard-shortcut" href={href}>{Icon && <span><Icon /></span>}<span><strong>{label}</strong>{detail && <small>{detail}</small>}</span><IconArrowRight /></Link>;
}

export function ConfirmButton({ children, message, onConfirm, className = "dashboard-inline-action", disabled = false }: { children: ReactNode; message: string; onConfirm: () => void | Promise<void>; className?: string; disabled?: boolean }) {
  return <button className={className} type="button" disabled={disabled} onClick={() => { if (window.confirm(message)) void onConfirm(); }}>{children}</button>;
}
