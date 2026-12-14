"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandMark, IconArrowUpRight, IconChart, IconGrid, IconMenu, IconMessage, IconPackage, IconReceipt, IconSettings, IconShield, IconStore, IconTag, IconX } from "@/components/Icons";
import LogoutButton from "@/components/LogoutButton";

type WorkspaceKind = "seller" | "admin";
type NavItem = {
  label: string;
  href: string;
  icon: typeof IconStore;
  exact?: boolean;
  tab?: string;
};

const sellerNavigation: NavItem[] = [
  { label: "Overview", href: "/dashboard/", icon: IconGrid, exact: true },
  { label: "Orders", href: "/dashboard/orders/", icon: IconReceipt },
  { label: "Products", href: "/dashboard/products/", icon: IconPackage },
  { label: "Categories", href: "/dashboard/categories/", icon: IconTag },
  { label: "Analytics", href: "/dashboard/analytics/", icon: IconChart },
  { label: "Subscription", href: "/dashboard/subscription/", icon: IconShield },
  { label: "Account", href: "/dashboard/account/", icon: IconSettings },
];

// Admin tabs remain rendered and authorized by AdminWorkspace. The query string
// only makes the existing views addressable from the shared navigation; it does
// not create any new route or bypass the server-side admin check.
const adminNavigation: NavItem[] = [
  { label: "Overview", href: "/admin/", icon: IconGrid, exact: true, tab: "overview" },
  { label: "Stores", href: "/admin/?tab=stores", icon: IconStore, exact: true, tab: "stores" },
  { label: "Content & catalogue", href: "/admin/?tab=content", icon: IconPackage, exact: true, tab: "content" },
  { label: "Payments", href: "/admin/?tab=payments", icon: IconReceipt, exact: true, tab: "payments" },
  { label: "Support", href: "/admin/?tab=support", icon: IconMessage, exact: true, tab: "support" },
  { label: "System", href: "/admin/?tab=system", icon: IconShield, exact: true, tab: "system" },
];

const pageLabels: Array<[string, string]> = [
  ["/dashboard/products/", "Products"],
  ["/dashboard/orders/", "Orders"],
  ["/dashboard/categories/", "Categories"],
  ["/dashboard/analytics/", "Analytics"],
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
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const navigation = kind === "admin" ? adminNavigation : sellerNavigation;
  const tab = searchParams.get("tab");
  const title = currentLabel(kind, pathname, tab);

  useEffect(() => {
    if (!drawerOpen) return;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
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

  return (
    <div className={`workspace-shell workspace-${kind}`}>
      <aside id="workspace-sidebar" className={`workspace-sidebar ${drawerOpen ? "is-open" : ""}`} aria-label={`${kind === "admin" ? "Admin" : "Seller"} workspace navigation`}>
        <div className="workspace-sidebar-head">
          <Link className="workspace-brand" href={kind === "admin" ? "/admin/" : "/dashboard/"} onClick={() => setDrawerOpen(false)} aria-label={`BEEVO ${kind} workspace home`}>
            <BrandMark size={34} />
            <span>BEEVO</span>
          </Link>
          <button ref={closeButtonRef} className="workspace-close" type="button" onClick={() => setDrawerOpen(false)} aria-label="Close navigation">
            <IconX />
          </button>
        </div>
        <p className="workspace-sidebar-label">{kind === "admin" ? "Operations" : "Workspace"}</p>
        <nav className="workspace-nav" aria-label="Workspace sections">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = isCurrent(item, pathname, tab);
            return <Link key={item.href} className={active ? "active" : ""} href={item.href} aria-current={active ? "page" : undefined} onClick={() => setDrawerOpen(false)}><Icon /><span>{item.label}</span></Link>;
          })}
        </nav>
        <div className="workspace-sidebar-foot">
          <Link href={kind === "admin" ? "/dashboard/" : "/"} onClick={() => setDrawerOpen(false)}><IconArrowUpRight /> {kind === "admin" ? "Seller dashboard" : "Back to BEEVO site"}</Link>
          <p>{kind === "admin" ? "Protected operations workspace" : "Your store, your control centre"}</p>
        </div>
      </aside>
      {drawerOpen && <button className="workspace-backdrop" type="button" aria-label="Close navigation" onClick={() => setDrawerOpen(false)} />}
      <div className="workspace-frame">
        <header className="workspace-topbar">
          <div className="workspace-topbar-left">
            <button className="workspace-menu" type="button" aria-label="Open navigation" aria-controls="workspace-sidebar" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(true)}>
              <IconMenu />
            </button>
            <div>
              <span className="workspace-overline">{kind === "admin" ? "BEEVO admin" : "Seller workspace"}</span>
              <strong>{title}</strong>
            </div>
          </div>
          <div className="workspace-topbar-actions">
            {kind === "seller" && <Link className="workspace-account-link" href="/dashboard/account/">Account</Link>}
            <LogoutButton />
          </div>
        </header>
        <main id="main" className="workspace-main">{children}</main>
      </div>
    </div>
  );
}
