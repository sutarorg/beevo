import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import OrderDetailView from "@/components/OrderDetailView";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Order details | Dashboard", robots: { index: false, follow: false } };

type Props = { params: Promise<{ id: string }> };

export default async function OrderDetailsPage({ params }: Props) {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { id } = await params;
  const context = await requireActiveSellerWorkspace(`/dashboard/orders/${id}/`);
  const { data: order, error } = await context.supabase.from("orders").select("id").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (error || !order) notFound();
  return <section className="section dashboard-section"><div className="wrap dashboard-detail-route"><OrderDetailView orderId={id} fullPage /></div></section>;
}
