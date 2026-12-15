import type { Metadata } from "next";
import StoreEditor from "@/components/StoreEditor";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Store editor | Dashboard", robots: { index: false, follow: false } };

export default async function StorePage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  await requireActiveSellerWorkspace("/dashboard/store/");
  return <section className="section dashboard-section"><div className="wrap"><StoreEditor /></div></section>;
}
