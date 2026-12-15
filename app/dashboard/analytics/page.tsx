import type { Metadata } from "next";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import AnalyticsDashboard from "@/components/AnalyticsDashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analytics | Dashboard", robots: { index: false, follow: false } };

export default async function AnalyticsPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  await requireActiveSellerWorkspace("/dashboard/analytics/");
  return <section className="section dashboard-section"><div className="wrap"><AnalyticsDashboard /></div></section>;
}
