import type { Metadata } from "next";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import SellerOverview from "@/components/SellerOverview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Overview | Dashboard", description: "BEEVO commerce command centre.", robots: { index: false, follow: false } };

export default async function Page() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user, supabase, store } = await requireActiveSellerWorkspace("/dashboard/");
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
  return <section className="section dashboard-section"><div className="wrap"><SellerOverview store={store} firstName={profile?.full_name?.split(" ")[0]} /></div></section>;
}
