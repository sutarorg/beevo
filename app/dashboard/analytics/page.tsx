import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import AnalyticsDashboard from "@/components/AnalyticsDashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analytics | Dashboard", robots: { index: false, follow: false } };

export default async function AnalyticsPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/analytics/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  return <section className="section dashboard-section"><div className="wrap"><AnalyticsDashboard /></div></section>;
}
