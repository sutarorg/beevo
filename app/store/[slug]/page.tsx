import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { BrandMark, IconArrowRight, IconCheck, IconMessage, IconPackage, IconShield } from "@/components/Icons";
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: `${slug} store`, description: `Shop ${slug} on BEEVO.` };
}
function money(paise: number) { return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`; }
export default async function Page({ params }: Props) {
  const { slug } = await params;
  if (!hasSupabasePublicConfig()) notFound();
  const supabase = await createClient();
  const { data: store, error } = await supabase.from("stores").select("id,name,business_name,description,slug,whatsapp_number,lifecycle_status,is_published").eq("slug", slug.toLowerCase()).eq("lifecycle_status", "published").eq("is_published", true).maybeSingle();
  if (error || !store) notFound();
  // The server client may carry a seller session. Members can read their own
  // unpublished catalogue through RLS, so enforce the public lifecycle boundary
  // explicitly before reading catalogue rows.
  const { data: eligible, error: eligibilityError } = await supabase.rpc("is_public_store", { target_store_id: store.id });
  if (eligibilityError || !eligible) notFound();
  const { data: products, error: productsError } = await supabase.from("products").select("id,name,slug,description,product_type,base_price_paise,compare_at_price_paise,inventory_tracking,available,category_id").eq("store_id", store.id).eq("publication_status", "published").eq("is_active", true).eq("available", true).order("created_at", { ascending: false });
  if (productsError) notFound();
  const productIds = (products ?? []).map((product) => product.id);
  const [{ data: variants }, { data: categories }] = await Promise.all([
    productIds.length ? supabase.from("product_variants").select("id,product_id,stock,available,is_active,price_paise,compare_at_price_paise").in("product_id", productIds).eq("is_active", true).eq("available", true) : Promise.resolve({ data: [] as any[] }),
    supabase.from("categories").select("id,name").eq("store_id", store.id).eq("publication_status", "published").order("sort_order"),
  ]);
  const categoryMap = new Map((categories ?? []).map((category) => [category.id, category.name]));
  const variantMap = new Map<string, any[]>();
  for (const variant of variants ?? []) variantMap.set(variant.product_id, [...(variantMap.get(variant.product_id) ?? []), variant]);
  const visibleProducts = (products ?? []).map((product) => {
    const productVariants = (variantMap.get(product.id) ?? []).filter((variant) => !product.inventory_tracking || variant.stock > 0);
    return { ...product, variants: productVariants, categoryName: product.category_id ? categoryMap.get(product.category_id) : undefined };
  }).filter((product) => product.variants.length > 0);
  const phone = store.whatsapp_number.replace(/\D/g, "");
  return <>
    <section className="storefront-hero"><div className="wrap storefront-wrap"><div className="storefront-brand"><BrandMark size={50} /><div><span className="eyebrow">Storefront</span><h1 className="h-lg">{store.name}</h1></div></div><p className="lead">{store.description || `Welcome to ${store.name}. Browse the current catalogue and message us on WhatsApp to place an order.`}</p><span className="storefront-live"><IconShield /> Published BEEVO store</span></div></section>
    <section className="section"><div className="wrap"><div className="storefront-heading"><div><span className="eyebrow">Available now</span><h2 className="h-md">Shop the catalogue</h2></div><a className="btn btn-dark" href={`https://wa.me/${phone}`}><IconMessage /> Message seller</a></div>{visibleProducts.length ? <div className="storefront-product-grid">{visibleProducts.map((product) => { const price = product.variants.reduce((lowest: number, variant: any) => Math.min(lowest, variant.price_paise), product.base_price_paise); return <article className="card storefront-product" key={product.id}><div className="storefront-product-art"><IconPackage /></div><div className="storefront-product-body">{product.categoryName && <span className="product-category">{product.categoryName}</span>}<h3>{product.name}</h3>{product.description && <p>{product.description}</p>}<div className="storefront-product-foot"><strong>{money(price)}</strong><span><IconCheck /> {product.product_type}</span></div><a className="read-more" href={`https://wa.me/${phone}?text=${encodeURIComponent(`Hi, I would like to ask about ${product.name}.`)}`}>Ask on WhatsApp <IconArrowRight /></a></div></article>; })}</div> : <div className="storefront-empty card"><div className="feat-icon"><IconPackage /></div><h2 className="h-md">No products are available yet.</h2><p className="lead">The seller has not published an available product. You can still message them directly.</p><a className="btn btn-dark" href={`https://wa.me/${phone}`}><IconMessage /> Message on WhatsApp</a></div>}</div></section>
    <section className="section-tight"><div className="wrap center"><Link className="read-more" href="/">Create your own store with BEEVO</Link></div></section>
  </>;
}
