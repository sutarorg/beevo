import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { getEligiblePublicStore, getPublicCategories, getPublicProducts, lowestPublicPrice } from "@/lib/server/storefront";
import { BrandMark, IconArrowRight, IconCheck, IconGrid, IconPackage } from "@/components/Icons";
import { StoreCartLink } from "@/components/StorefrontCart";
import StorefrontAnalytics from "@/components/StorefrontAnalytics";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string; categorySlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, categorySlug } = await params;
  return { title: `${categorySlug} · ${slug}`, description: `Browse the ${categorySlug} collection on BEEVO.` };
}

export default async function Page({ params }: Props) {
  const { slug, categorySlug } = await params;
  if (!hasSupabasePublicConfig()) notFound();
  const supabase = await createClient();
  const store = await getEligiblePublicStore(supabase, slug);
  if (!store) notFound();
  const categories = await getPublicCategories(supabase, store.id);
  const category = categories.find((candidate: any) => candidate.slug === categorySlug.toLowerCase());
  if (!category) notFound();
  const products = await getPublicProducts(supabase, store.id, { categoryId: category.id });
  return <>
    <StorefrontAnalytics slug={slug} />
    <section className="storefront-hero storefront-hero-compact"><div className="wrap storefront-wrap"><div className="storefront-topbar"><Link className="storefront-brand" href={`/store/${slug}/`}><BrandMark size={42} /><span>{store.name}</span></Link><StoreCartLink /></div></div></section>
    <section className="section"><div className="wrap"><div className="storefront-heading"><div><Link className="back-link" href={`/store/${slug}/`}><IconGrid /> All products</Link><span className="eyebrow">Collection</span><h1 className="h-lg">{category.name}</h1><p className="lead">Published products in this collection.</p></div></div>{products.length ? <div className="storefront-product-grid">{products.map((product: any) => <article className="card storefront-product" key={product.id}><div className="storefront-product-art">{product.images?.[0]?.image_url ? product.images[0].media_type === "video" ? <video className="storefront-product-video" src={product.images[0].image_url} muted playsInline preload="metadata" aria-label={`${product.name} product video`} /> : <Image src={product.images[0].image_url} alt={product.images[0].alt_text || `${product.name} product image`} fill sizes="(max-width: 560px) 100vw, (max-width: 960px) 50vw, 33vw" /> : <IconPackage />}</div><div className="storefront-product-body"><h2>{product.name}</h2>{product.description && <p>{product.description}</p>}<div className="storefront-product-foot"><strong>{formatMoney(lowestPublicPrice(product))}</strong><span><IconCheck /> {product.product_type}</span></div><Link className="read-more" href={`/store/${slug}/products/${product.slug}/`}>View product <IconArrowRight /></Link></div></article>)}</div> : <div className="storefront-empty card"><IconPackage /><h2 className="h-md">Nothing available in this collection.</h2><Link className="btn btn-dark" href={`/store/${slug}/`}>Back to catalogue</Link></div>}</div></section>
  </>;
}

function formatMoney(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
