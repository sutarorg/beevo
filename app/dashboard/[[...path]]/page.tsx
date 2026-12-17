import type { Metadata } from "next";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import SellerDashboardMaintenance from "@/components/SellerDashboardMaintenance";
import { requireActiveSellerWorkspace, requireVerifiedSeller } from "@/lib/server/seller-access";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Seller workspace", robots: { index: false, follow: false } };

type Props = { params: Promise<{ path?: string[] }>; searchParams: Promise<{ result?: string }> };

function routePath(path: string[] | undefined) {
  const segments = path ?? [];
  return `/dashboard/${segments.map((segment) => encodeURIComponent(segment)).join("/")}${segments.length ? "/" : ""}`;
}

export default async function SellerDashboardMaintenanceRoute({ params, searchParams }: Props) {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { path } = await params;
  const { result } = await searchParams;
  const nextPath = routePath(path);

  // Keep the former workspace entitlement gate for seller screens. The
  // subscription surface historically allowed verified users to recover or
  // renew without an active store, so its temporary boundary uses auth only.
  // The maintenance UI itself remains reachable only after this server check.
  if (path?.[0] === "subscription") await requireVerifiedSeller(nextPath);
  else await requireActiveSellerWorkspace(nextPath);

  return <SellerDashboardMaintenance result={result} />;
}
