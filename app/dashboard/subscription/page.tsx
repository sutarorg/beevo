import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import SubscriptionWorkspace from "@/components/SubscriptionWorkspace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Subscription | Dashboard", robots: { index: false, follow: false } };

type Props = { searchParams: Promise<{ result?: string }> };

export default async function SubscriptionPage({ searchParams }: Props) {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/subscription/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  const params = await searchParams;
  return <section className="section dashboard-section"><div className="wrap"><SubscriptionWorkspace result={params.result} /></div></section>;
}
