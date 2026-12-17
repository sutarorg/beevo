import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { getEligiblePublicStore, getPublicCategories, getPublicProducts, getPublicStorefrontSettings, lowestPublicPrice } from "@/lib/server/storefront";
import { BrandMark, IconArrowRight, IconCheck, IconGrid, IconMessage, IconPackage, IconShield } from "@/components/Icons";
import { StoreCartLink } from "@/components/StorefrontCart";
import StorefrontAnalytics from "@/components/StorefrontAnalytics";
import TrackedWhatsAppLink from "@/components/TrackedWhatsAppLink";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: `${slug} store`, description: `Shop ${slug} on BEEVO.` };
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (!hasSupabasePublicConfig()) notFound();
  const supabase = await createClient();
  const store = await getEligiblePublicStore(supabase, slug);
  if (!store) notFound();
  const [categories, rawProducts, settings] = await Promise.all([
    getPublicCategories(supabase, store.id),
    getPublicProducts(supabase, store.id),
    getPublicStorefrontSettings(supabase, store.id),
  ]);
  const categoryMap = new Map((categories as any[]).map((category) => [category.id, category.name]));
  const products = (rawProducts as any[]).map((product) => ({ ...product, categoryName: product.category_id ? categoryMap.get(product.category_id) : undefined }));
  const phone = store.whatsapp_number.replace(/\D/g, "");
  const logoUrl = store.logo_path ? `/api/storefront/logos/${encodeURIComponent(store.slug)}/` : null;
  return <>
    <StorefrontAnalytics slug={slug} />
    <section className="storefront-hero"><div className="wrap storefront-wrap">{settings.show_announcement && settings.announcement && <div className="storefront-announcement">{settings.announcement}</div>}<div className="storefront-topbar"><div className="storefront-brand">{logoUrl ? <Image src={logoUrl} alt={`${store.name} logo`} width={50} height={50} className="storefront-logo" /> : <BrandMark size={50} />}<div><span className="eyebrow">BEEVO storefront</span><h1 className="h-lg">{store.name}</h1></div></div><StoreCartLink /></div>{settings.tagline && <p className="storefront-tagline">{settings.tagline}</p>}<p className="lead">{store.description || `Welcome to ${store.name}. Browse the current catalogue and place a customer-controlled order through WhatsApp.`}</p><span className="storefront-live"><IconShield /> Published and available</span></div></section>
    <section className="section"><div className="wrap"><div className="storefront-heading"><div><span className="eyebrow">Available now</span><h2 className="h-md">Shop the catalogue</h2></div><TrackedWhatsAppLink slug={slug} className="btn btn-dark" href={`https://wa.me/${phone}`}><IconMessage /> Message seller</TrackedWhatsAppLink></div>{categories.length > 0 && <nav className="store-category-nav" aria-label="Product collections"><Link className="active" href={`/store/${slug}/`}><IconGrid /> All products</Link>{categories.map((category) => <Link key={category.id} href={`/store/${slug}/collections/${category.slug}/`}>{category.name}</Link>)}</nav>}{products.length ? <div className="storefront-product-grid">{products.map((product: any) => <article className="card storefront-product" key={product.id}><div className="storefront-product-art">{product.images?.[0]?.image_url ? product.images[0].media_type === "video" ? <video className="storefront-product-video" src={product.images[0].image_url} muted playsInline preload="metadata" aria-label={`${product.name} product video`} /> : <Image src={product.images[0].image_url} alt={product.images[0].alt_text || `${product.name} product image`} fill sizes="(max-width: 560px) 100vw, (max-width: 960px) 50vw, 33vw" /> : <IconPackage />}</div><div className="storefront-product-body">{product.categoryName && <span className="product-category">{product.categoryName}</span>}<h3>{product.name}</h3>{product.description && <p>{product.description}</p>}<div className="storefront-product-foot"><strong>{formatMoney(lowestPublicPrice(product))}</strong><span><IconCheck /> {product.product_type}</span></div><Link className="read-more" href={`/store/${slug}/products/${product.slug}/`}>View product <IconArrowRight /></Link></div></article>)}</div> : <div className="storefront-empty card"><div className="feat-icon"><IconPackage /></div><h2 className="h-md">No products are available yet.</h2><p className="lead">The seller has not published an available product. You can still message them directly.</p><TrackedWhatsAppLink slug={slug} className="btn btn-dark" href={`https://wa.me/${phone}`}><IconMessage /> Message on WhatsApp</TrackedWhatsAppLink></div>}</div></section>
    {(settings.shipping_policy || settings.return_policy || settings.terms_policy) && <section className="section-tight storefront-policies"><div className="wrap"><div className="storefront-heading"><div><span className="eyebrow">Store information</span><h2 className="h-md">Before you order</h2></div></div><div className="storefront-policy-grid">{settings.shipping_policy && <details className="card"><summary>Shipping and delivery</summary><p>{settings.shipping_policy}</p></details>}{settings.return_policy && <details className="card"><summary>Returns and refunds</summary><p>{settings.return_policy}</p></details>}{settings.terms_policy && <details className="card"><summary>Customer terms</summary><p>{settings.terms_policy}</p></details>}</div></div></section>}
    <section className="section-tight"><div className="wrap center"><p className="storefront-contact">{store.contact_phone && <>Call {store.contact_phone}</>}{store.contact_phone && store.contact_email && " · "}{store.contact_email && <a href={`mailto:${store.contact_email}`}>{store.contact_email}</a>}</p><Link className="read-more" href="/">Create your own store with BEEVO</Link></div></section>
  </>;
}

function formatMoney(paise: number) {
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
