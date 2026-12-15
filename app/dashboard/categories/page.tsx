import type { Metadata } from "next";
import CategoriesManager from "@/components/CategoriesManager";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Categories | Dashboard", robots: { index: false, follow: false } };
export default async function CategoriesPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  await requireActiveSellerWorkspace("/dashboard/categories/");
  return <section className="section dashboard-section"><div className="wrap narrow-workspace"><CategoriesManager /></div></section>;
}
