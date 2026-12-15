import type { Metadata } from "next";
import ProductManager from "@/components/ProductManager";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";
import AuthConfigNotice from "@/components/AuthConfigNotice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Products | Dashboard", robots: { index: false, follow: false } };

export default async function ProductsPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  await requireActiveSellerWorkspace("/dashboard/products/");
  return <section className="section dashboard-section"><div className="wrap"><ProductManager /></div></section>;
}
