"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark, IconArrowUpRight, IconChart, IconChevronLeft, IconChevronRight, IconGrid, IconMenu, IconMessage, IconPackage, IconPalette, IconPercent, IconReceipt, IconSettings, IconShield, IconStore, IconTag, IconUser, IconX } from "@/components/Icons";
import LogoutButton from "@/components/LogoutButton";

type WorkspaceKind = "seller" | "admin";
type NavItem = {
  label: string;
  href: string;
  icon: typeof IconStore;
  exact?: boolean;
  tab?: string;
};
type Identity = { email: string | null; fullName: string | null; avatarUrl: string | null; store?: { slug: string; name: string } | null };

const sellerNavigation: NavItem[] = [
  { label: "Overview", href: "/dashboard/", icon: IconGrid, exact: true },
  { label: "Orders", href: "/dashboard/orders/", icon: IconReceipt },
  { label: "Products", href: "/dashboard/products/", icon: IconPackage },
  { label: "Categories", href: "/dashboard/categories/", icon: IconTag },
  { label: "Discounts", href: "/dashboard/discounts/", icon: IconPercent },
  { label: "Analytics", href: "/dashboard/analytics/", icon: IconChart },
  { label: "Store", href: "/dashboard/store/", icon: IconPalette },
  { label: "Subscription", href: "/dashboard/subscription/", icon: IconShield },
  { label: "Account", href: "/dashboard/account/", icon: IconUser },
];

const adminNavigation: NavItem[] = [
  { label: "Overview", href: "/admin/", icon: IconGrid, exact: true, tab: "overview" },
  { label: "Sellers", href: "/admin/?tab=sellers", icon: IconMessage, exact: true, tab: "sellers" },
  { label: "Stores", href: "/admin/?tab=stores", icon: IconStore, exact: true, tab: "stores" },
  { label: "Products / catalogue", href: "/admin/?tab=content", icon: IconPackage, exact: true, tab: "content" },
  { label: "Subscriptions", href: "/admin/?tab=subscriptions", icon: IconShield, exact: true, tab: "subscriptions" },
  { label: "Payments", href: "/admin/?tab=payments", icon: IconReceipt, exact: true, tab: "payments" },
  { label: "Support", href: "/admin/?tab=support", icon: IconMessage, exact: true, tab: "support" },
  { label: "Email outbox", href: "/admin/?tab=outbox", icon: IconMessage, exact: true, tab: "outbox" },
  { label: "System", href: "/admin/?tab=system", icon: IconSettings, exact: true, tab: "system" },
  { label: "Audit logs", href: "/admin/?tab=audit", icon: IconShield, exact: true, tab: "audit" },
];

const pageLabels: Array<[string, string]> = [
  ["/dashboard/products/", "Products"],
  ["/dashboard/orders/", "Orders"],
  ["/dashboard/categories/", "Categories"],
  ["/dashboard/discounts/", "Discounts"],
  ["/dashboard/analytics/", "Analytics"],
  ["/dashboard/store/", "Store"],
  ["/dashboard/subscription/", "Subscription"],
  ["/dashboard/account/", "Account"],
  ["/dashboard/", "Overview"],
  ["/admin/", "Admin operations"],
];

function isCurrent(item: NavItem, pathname: string, tab: string | null) {
  if (item.tab) return pathname === "/admin/" && (tab ?? "overview") === item.tab;
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(item.href);
}

function currentLabel(kind: WorkspaceKind, pathname: string, tab: string | null) {
  if (kind === "admin") return adminNavigation.find((item) => isCurrent(item, pathname, tab))?.label ?? "Admin operations";
  return pageLabels.find(([prefix]) => pathname === prefix || (prefix !== "/dashboard/" && pathname.startsWith(prefix)))?.[1] ?? "Overview";
}

export default function WorkspaceShell({ kind, children }: { kind: WorkspaceKind; children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const navigation = kind === "admin" ? adminNavigation : sellerNavigation;
  const tab = searchParams.get("tab");
  const title = currentLabel(kind, pathname, tab);

  useEffect(() => {
    const stored = window.localStorage.getItem("beevo.workspace.sidebar-collapsed");
    if (stored === "true") setCollapsed(true);

    async function refreshIdentity() {
      try {
        const response = await fetch("/api/me/", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) return;
        const payload = await response.json();
        setIdentity({
          email: payload.user?.email ?? null,
          fullName: payload.profile?.full_name ?? null,
          avatarUrl: payload.profile?.avatar_url ?? null,
          store: payload.store ? { slug: payload.store.slug, name: payload.store.name } : null,
        });
        setAvatarFailed(false);
      } catch {
        // The shell still has an initials fallback when the identity request is unavailable.
      }
    }

    void refreshIdentity();
    window.addEventListener("beevo:identity-updated", refreshIdentity);
    return () => window.removeEventListener("beevo:identity-updated", refreshIdentity);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const sidebar = document.getElementById("workspace-sidebar");
      if (!sidebar) return;
      const focusable = Array.from(sidebar.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])"));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus.current?.focus();
    };
  }, [drawerOpen]);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem("beevo.workspace.sidebar-collapsed", String(next));
      return next;
    });
  }

  const displayName = identity?.fullName || identity?.email?.split("@")[0] || "Workspace account";
  const initial = displayName.slice(0, 1).toUpperCase();

  return (
    <div className={`workspace-shell workspace-${kind} ${collapsed ? "workspace-collapsed" : ""}`}>
      <aside id="workspace-sidebar" className={`workspace-sidebar ${drawerOpen ? "is-open" : ""}`} aria-label={`${kind === "admin" ? "Admin" : "Seller"} workspace navigation`}>
        <div className="workspace-sidebar-head">
          <Link className="workspace-brand" href={kind === "admin" ? "/admin/" : "/dashboard/"} onClick={() => setDrawerOpen(false)} aria-label={`BEEVO ${kind} workspace home`}>
            <BrandMark size={34} />
            <span className="workspace-brand-name">BEEVO</span>
          </Link>
          <div className="workspace-head-actions">
            <button className="workspace-collapse" type="button" onClick={toggleCollapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
              {collapsed ? <IconChevronRight /> : <IconChevronLeft />}
            </button>
            <button ref={closeButtonRef} className="workspace-close" type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation">
              <IconX />
            </button>
          </div>
        </div>
        <p className="workspace-sidebar-label">{kind === "admin" ? "Operations" : "Workspace"}</p>
        <nav className="workspace-nav" aria-label="Workspace sections">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = isCurrent(item, pathname, tab);
            return <Link key={item.href} className={active ? "active" : ""} href={item.href} aria-current={active ? "page" : undefined} onClick={() => setDrawerOpen(false)} title={collapsed ? item.label : undefined}><Icon /><span>{item.label}</span></Link>;
          })}
        </nav>
        <div className="workspace-sidebar-foot">
          <Link className="workspace-identity" href={kind === "admin" ? "/admin/" : "/dashboard/account/"} onClick={() => setDrawerOpen(false)} title={collapsed ? displayName : undefined}>
            <span className="workspace-avatar" aria-label={identity?.avatarUrl && !avatarFailed ? "Profile image" : `Profile initials ${initial}`}>
              {identity?.avatarUrl && !avatarFailed ? <img src={identity.avatarUrl} alt="" onError={() => setAvatarFailed(true)} /> : initial}
            </span>
            <span className="workspace-identity-copy"><strong>{displayName}</strong><small>{kind === "admin" ? "Administrator" : "Seller account"}</small></span>
          </Link>
          <Link className="workspace-site-link" href={kind === "admin" ? "/dashboard/" : "/"} onClick={() => setDrawerOpen(false)}><IconArrowUpRight /> <span>{kind === "admin" ? "Seller dashboard" : "Back to BEEVO site"}</span></Link>
        </div>
      </aside>
      {drawerOpen && <button className="workspace-backdrop" type="button" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />}
      <div className="workspace-frame">
        <header className="workspace-topbar">
          <div className="workspace-topbar-left">
            <button className="workspace-menu" type="button" aria-label="Open navigation" aria-controls="workspace-sidebar" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}>
              <IconMenu />
            </button>
            <nav className="workspace-breadcrumbs" aria-label="Breadcrumb"><span className="workspace-overline"><Link href={kind === "admin" ? "/admin/" : "/dashboard/"}>BEEVO</Link> / {kind === "admin" ? "Admin" : "Seller workspace"}</span><strong>{title}</strong></nav>
          </div>
          <div className="workspace-topbar-actions">
            {kind === "seller" && identity?.store?.slug && <Link className="workspace-view-store" href={`/store/${identity.store.slug}/`}><IconStore /> <span>View store</span></Link>}
            {kind === "seller" && <Link className="workspace-account-link" href="/dashboard/account/">Account</Link>}
            <LogoutButton />
          </div>
        </header>
        <main id="main" className="workspace-main">{children}</main>
      </div>
    </div>
  );
}
