"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark, IconArrowUpRight, IconBag, IconChart, IconGrid, IconMenu, IconPackage, IconPercent, IconReceipt, IconSettings, IconStore, IconUser, IconX } from "@/components/Icons";
import { sellerFetch, type MeResponse, publicStoreUrl } from "@/lib/seller-api";
import { SellerError, SellerLoading } from "./SellerUI";

const primaryNavigation: Array<{ href: string; label: string; icon: typeof IconGrid; exact?: boolean }> = [
  { href: "/dashboard/", label: "Overview", icon: IconGrid, exact: true },
  { href: "/dashboard/orders/", label: "Orders", icon: IconReceipt },
  { href: "/dashboard/products/", label: "Products", icon: IconPackage },
  { href: "/dashboard/categories/", label: "Categories", icon: IconGrid },
  { href: "/dashboard/discounts/", label: "Discounts", icon: IconPercent },
  { href: "/dashboard/analytics/", label: "Analytics", icon: IconChart },
];
const managementNavigation: Array<{ href: string; label: string; icon: typeof IconGrid; exact?: boolean }> = [
  { href: "/dashboard/store/", label: "Store", icon: IconStore },
  { href: "/dashboard/subscription/", label: "Subscription", icon: IconBag },
  { href: "/dashboard/account/", label: "Account", icon: IconUser },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(href);
}

function displayName(me: MeResponse | null) {
  return me?.profile?.full_name?.trim() || me?.user.email?.split("@")[0] || "Seller";
}

export default function SellerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [meError, setMeError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    sellerFetch<MeResponse>("/api/me/").then((data) => { if (alive) setMe(data); }).catch((error) => { if (alive) setMeError(error instanceof Error ? error.message : "We could not load your account."); });
    return () => { alive = false; };
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileOpen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const crumb = useMemo(() => {
    const match = [...primaryNavigation, ...managementNavigation].find((item) => isActive(pathname, item.href, item.exact));
    if (match) return match.label;
    if (pathname.includes("/products/")) return "Product editor";
    if (pathname.includes("/orders/")) return "Order details";
    if (pathname.includes("/categories/")) return "Category editor";
    if (pathname.includes("/discounts/")) return "Discount editor";
    return "Seller workspace";
  }, [pathname]);

  async function logout() {
    await fetch("/api/auth/logout/", { method: "POST", credentials: "same-origin" }).catch(() => null);
    window.location.assign("/login/");
  }

  return <div className={`seller-shell ${mobileOpen ? "seller-shell-menu-open" : ""}`}>
    <aside className="seller-sidebar" aria-label="Seller workspace navigation">
      <div className="seller-sidebar-top"><Link href="/dashboard/" className="seller-brand"><BrandMark size={36} /><span>BEEVO</span></Link><button className="seller-mobile-close" type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><IconX /></button></div>
      <div className="seller-store-context">
        <span className="seller-store-avatar"><IconStore /></span><div><strong>{me ? displayName(me) : "Seller workspace"}</strong><small>{me?.store?.name ?? "Loading store…"}</small></div>
      </div>
      <nav className="seller-nav" aria-label="Primary">
        <span className="seller-nav-label">Workspace</span>
        {primaryNavigation.map(({ href, label, icon: Icon, exact }) => <Link key={href} href={href} prefetch className={isActive(pathname, href, exact) ? "is-active" : ""} aria-current={isActive(pathname, href, exact) ? "page" : undefined}><Icon /><span>{label}</span></Link>)}
        <span className="seller-nav-label seller-nav-label-spaced">Manage</span>
        {managementNavigation.map(({ href, label, icon: Icon }) => <Link key={href} href={href} prefetch className={isActive(pathname, href) ? "is-active" : ""} aria-current={isActive(pathname, href) ? "page" : undefined}><Icon /><span>{label}</span></Link>)}
      </nav>
      <div className="seller-sidebar-bottom">
        {me?.store?.slug ? <Link className="seller-store-link" href={publicStoreUrl(me.store.slug)} target="_blank" rel="noreferrer"><IconArrowUpRight /> View storefront</Link> : <span className="seller-store-link seller-store-link-muted"><IconStore /> Store setup</span>}
        <button className="seller-logout" type="button" onClick={logout}><IconSettings /> Log out</button>
      </div>
    </aside>
    {mobileOpen && <button className="seller-backdrop" type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <div className="seller-main-frame">
      <header className="seller-topbar"><button className="seller-menu-button" type="button" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><IconMenu /></button><div className="seller-breadcrumb"><span>BEEVO seller workspace</span><strong>{crumb}</strong></div><div className="seller-topbar-actions">{me?.store?.slug && <Link className="seller-topbar-store" href={publicStoreUrl(me.store.slug)} target="_blank" rel="noreferrer">Storefront <IconArrowUpRight /></Link>}<Link className="seller-avatar-button" href="/dashboard/account/" aria-label="Open account">{me?.profile?.avatar_url ? <img src={me.profile.avatar_url} alt="" /> : displayName(me).slice(0, 1).toUpperCase()}</Link></div></header>
      <main className="seller-main">{meError && <div className="seller-shell-error"><SellerError message={meError} /></div>}{children}</main>
    </div>
  </div>;
}

export function SellerShellFallback() {
  return <div className="seller-shell-fallback"><SellerLoading rows={6} /></div>;
}
