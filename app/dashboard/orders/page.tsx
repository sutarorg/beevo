import type { Metadata } from "next";
import OrderManager from "@/components/OrderManager";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";
import AuthConfigNotice from "@/components/AuthConfigNotice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Orders | Dashboard", robots: { index: false, follow: false } };

export default async function OrdersPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  await requireActiveSellerWorkspace("/dashboard/orders/");
  return <section className="section dashboard-section"><div className="wrap"><OrderManager /></div></section>;
}
