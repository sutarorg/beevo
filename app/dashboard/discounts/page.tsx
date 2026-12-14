import type { Metadata } from "next";
import { redirect } from "next/navigation";
import DiscountManager from "@/components/DiscountManager";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Discounts | Dashboard", robots: { index: false, follow: false } };

export default async function DiscountsPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/discounts/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  return <section className="section dashboard-section"><div className="wrap"><DiscountManager /></div></section>;
}
