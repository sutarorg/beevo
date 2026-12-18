"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { IconArrowLeft, IconArrowRight, IconCheck, IconChevronLeft, IconChevronRight, IconLoader, IconSearch, IconShield } from "@/components/Icons";
import { money } from "@/lib/seller-api";

export function SellerPageHeader({ eyebrow, title, description, actions, backHref }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode; backHref?: string }) {
  return <div className="seller-page-header">
    <div className="seller-heading-copy">
      {backHref && <Link className="seller-back-link" href={backHref}><IconArrowLeft /> Back</Link>}
      {eyebrow && <span className="seller-eyebrow">{eyebrow}</span>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className="seller-header-actions">{actions}</div>}
  </div>;
}

export function SellerMetric({ label, value, detail, tone = "default", href }: { label: string; value: ReactNode; detail?: string; tone?: "default" | "lime" | "dark" | "warning"; href?: string }) {
  const content = <div className={`seller-metric seller-metric-${tone}`}><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>;
  return href ? <Link className="seller-metric-link" href={href}>{content}</Link> : content;
}

export function SellerPanel({ title, description, actions, children, className = "" }: { title?: string; description?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`seller-panel ${className}`}>
    {(title || description || actions) && <div className="seller-panel-heading"><div>{title && <h2>{title}</h2>}{description && <p>{description}</p>}</div>{actions && <div className="seller-panel-actions">{actions}</div>}</div>}
    {children}
  </section>;
}

export function SellerButton({ children, variant = "dark", type = "button", disabled, onClick, href, className = "", target, rel }: { children: ReactNode; variant?: "dark" | "lime" | "quiet" | "danger"; type?: "button" | "submit"; disabled?: boolean; onClick?: () => void; href?: string; className?: string; target?: string; rel?: string }) {
  const classes = `seller-button seller-button-${variant} ${className}`;
  if (href) return <Link className={classes} href={href} target={target} rel={rel}>{children}</Link>;
  return <button className={classes} type={type} disabled={disabled} onClick={onClick}>{children}</button>;
}

export function SellerStatus({ value }: { value: string | null | undefined }) {
  const safe = String(value ?? "unknown");
  return <span className={`seller-status seller-status-${safe.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>{safe.replaceAll("_", " ")}</span>;
}

export function SellerSearch({ value, onChange, placeholder = "Search" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="seller-search"><IconSearch /><span className="seller-visually-hidden">{placeholder}</span><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}

export function SellerNotice({ kind = "info", children }: { kind?: "info" | "success" | "error" | "warning"; children: ReactNode }) {
  return <div className={`seller-notice seller-notice-${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

export function SellerLoading({ rows = 4 }: { rows?: number }) {
  return <div className="seller-loading" aria-label="Loading" aria-busy="true"><span className="seller-loading-bar seller-loading-title" />{Array.from({ length: rows }, (_, index) => <span className="seller-loading-bar" key={index} style={{ width: `${72 + (index % 3) * 8}%` }} />)}</div>;
}

export function SellerError({ message, retry }: { message: string; retry?: () => void }) {
  return <SellerNotice kind="error"><span>{message}</span>{retry && <button className="seller-inline-action" type="button" onClick={retry}>Try again</button>}</SellerNotice>;
}

export function SellerEmpty({ title, detail, action }: { title: string; detail: string; action?: ReactNode }) {
  return <div className="seller-empty"><span className="seller-empty-mark"><IconCheck /></span><h2>{title}</h2><p>{detail}</p>{action}</div>;
}

export function SellerTable({ children, minWidth = 720 }: { children: ReactNode; minWidth?: number }) {
  return <div className="seller-table-scroll"><table className="seller-table" style={{ minWidth }}>{children}</table></div>;
}

export function SellerPagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return <div className="seller-pagination"><span>Showing {Math.min((page - 1) * pageSize + 1, total)}–{Math.min(page * pageSize, total)} of {total}</span><div><button type="button" className="seller-pagination-button" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page"><IconChevronLeft /></button><strong>Page {page} of {pages}</strong><button type="button" className="seller-pagination-button" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page"><IconChevronRight /></button></div></div>;
}

export function SellerFormActions({ busy, onCancel, submitLabel = "Save changes" }: { busy?: boolean; onCancel?: () => void; submitLabel?: string }) {
  return <div className="seller-form-actions">{onCancel && <SellerButton variant="quiet" onClick={onCancel}>Cancel</SellerButton>}<SellerButton type="submit" variant="lime" disabled={busy}>{busy ? <><IconLoader className="seller-spin" /> Saving…</> : <>{submitLabel} <IconArrowRight /></>}</SellerButton></div>;
}

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return <label className={`seller-field ${className}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Money({ paise, compact = false }: { paise: number | null | undefined; compact?: boolean }) {
  if (!compact) return <>{money(paise)}</>;
  const amount = Number(paise ?? 0);
  const rupees = Math.round(amount / 100);
  return <>{rupees >= 100000 ? `₹${(rupees / 100000).toFixed(1)}L` : rupees >= 1000 ? `₹${(rupees / 1000).toFixed(1)}k` : money(paise)}</>;
}

export function SellerDisclosure({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return <details className="seller-disclosure" open={open}><summary>{title}</summary><div>{children}</div></details>;
}

export function SellerProtectedNote({ children }: { children: ReactNode }) {
  return <p className="seller-protected-note"><IconShield /> {children}</p>;
}
