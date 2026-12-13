import type { Metadata } from "next";
import { redirect } from "next/navigation";
import ProductManager from "@/components/ProductManager";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Products | Dashboard", robots: { index: false, follow: false } };

export default async function ProductsPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/products/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  return <section className="section dashboard-section"><div className="wrap"><ProductManager /></div></section>;
}
