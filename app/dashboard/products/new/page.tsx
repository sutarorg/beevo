import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import ProductEditor from "@/components/ProductEditor";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import { IconArrowLeft } from "@/components/Icons";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add product | Dashboard", robots: { index: false, follow: false } };
export default async function NewProductPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/products/new/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  return <section className="section dashboard-section"><div className="wrap narrow-workspace"><Link className="back-link" href="/dashboard/products/"><IconArrowLeft /> Back to products</Link><div className="workspace-head compact"><div><span className="eyebrow">Catalogue</span><h1 className="h-lg" style={{ marginTop: 14 }}>Add a product</h1><p className="lead">Start with the customer-facing details. You can add options, images and inventory next.</p></div></div><ProductEditor /></div></section>;
}
