import type { Metadata } from "next";
import Link from "next/link";
import ProductEditor from "@/components/ProductEditor";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import { IconArrowLeft } from "@/components/Icons";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Product Studio | Dashboard", robots: { index: false, follow: false } };
export default async function NewProductPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  await requireActiveSellerWorkspace("/dashboard/products/new/");
  return <section className="section dashboard-section"><div className="wrap"><Link className="back-link" href="/dashboard/products/"><IconArrowLeft /> Back to products</Link><ProductEditor /></div></section>;
}
