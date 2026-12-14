import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import SellerOverview from "@/components/SellerOverview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Overview | Dashboard", description: "BEEVO commerce command centre.", robots: { index: false, follow: false } };

export default async function Page() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user, supabase } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  const [{ data: profile }, { data: store }] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
    supabase.from("stores").select("id,name,slug,selected_plan_id,lifecycle_status,is_published").eq("owner_id", user.id).maybeSingle(),
  ]);
  if (!store) redirect("/onboarding/");
  return <section className="section dashboard-section"><div className="wrap"><SellerOverview store={store} firstName={profile?.full_name?.split(" ")[0]} /></div></section>;
}
