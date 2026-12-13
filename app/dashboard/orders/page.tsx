import type { Metadata } from "next";
import { redirect } from "next/navigation";
import OrderManager from "@/components/OrderManager";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Orders | Dashboard", robots: { index: false, follow: false } };

export default async function OrdersPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/orders/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  return <section className="section dashboard-section"><div className="wrap"><OrderManager /></div></section>;
}
