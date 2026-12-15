import type { Metadata } from "next";
import DiscountManager from "@/components/DiscountManager";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Discounts | Dashboard", robots: { index: false, follow: false } };

export default async function DiscountsPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  await requireActiveSellerWorkspace("/dashboard/discounts/");
  return <section className="section dashboard-section"><div className="wrap"><DiscountManager /></div></section>;
}
