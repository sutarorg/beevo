import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductDetailManager from "@/components/ProductDetailManager";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import { IconArrowLeft } from "@/components/Icons";
import { requireActiveSellerWorkspace } from "@/lib/server/seller-access";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit product | Dashboard", robots: { index: false, follow: false } };
export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { id } = await params;
  const context = await requireActiveSellerWorkspace(`/dashboard/products/${id}/`);
  const { data: product } = await context.supabase.from("products").select("*").eq("id", id).eq("store_id", context.store.id).maybeSingle();
  if (!product) notFound();
  return <section className="section dashboard-section"><div className="wrap narrow-workspace"><Link className="back-link" href="/dashboard/products/"><IconArrowLeft /> Back to products</Link><div className="workspace-head compact"><div><span className="eyebrow">Catalogue / {product.product_type}</span><h1 className="h-lg" style={{ marginTop: 14 }}>{product.name}</h1><p className="lead">Manage publication, product details, media and inventory from one place.</p></div></div><ProductDetailManager product={product} storeSlug={context.store.slug} /></div></section>;
}
