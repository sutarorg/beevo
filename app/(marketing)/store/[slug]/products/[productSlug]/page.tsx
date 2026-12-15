import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { getEligiblePublicStore, getPublicProducts } from "@/lib/server/storefront";
import { BrandMark, IconArrowLeft, IconCheck, IconMessage, IconPackage, IconShield } from "@/components/Icons";
import ProductPurchaseCard from "@/components/ProductPurchaseCard";
import { StoreCartLink } from "@/components/StorefrontCart";
import StorefrontAnalytics from "@/components/StorefrontAnalytics";
import TrackedWhatsAppLink from "@/components/TrackedWhatsAppLink";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string; productSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, productSlug } = await params;
  return { title: `${productSlug} · ${slug}`, description: `View ${productSlug} on BEEVO.` };
}

export default async function Page({ params }: Props) {
  const { slug, productSlug } = await params;
  if (!hasSupabasePublicConfig()) notFound();
  const supabase = await createClient();
  const store = await getEligiblePublicStore(supabase, slug);
  if (!store) notFound();
  const products = await getPublicProducts(supabase, store.id, { productSlug });
  const product = products[0] as any;
  if (!product) notFound();

  const [{ data: options, error: optionsError }, { data: fields, error: fieldsError }, { data: attributes, error: attributesError }] = await Promise.all([
    supabase.from("product_options").select("id,name,sort_order").eq("product_id", product.id).eq("is_active", true).order("sort_order"),
    supabase.from("product_input_fields").select("id,name,field_type,options,is_required,sort_order").eq("product_id", product.id).eq("is_active", true).order("sort_order"),
    supabase.from("product_attributes").select("id,key,value").eq("product_id", product.id).eq("is_public", true).order("id"),
  ]);
  if (optionsError || fieldsError || attributesError) notFound();
  const optionIds = (options ?? []).map((option) => option.id);
  const [{ data: optionValues, error: optionValuesError }, { data: variantLinks, error: variantLinksError }] = await Promise.all([
    optionIds.length ? supabase.from("product_option_values").select("id,option_id,value,sort_order").in("option_id", optionIds).eq("is_active", true).order("sort_order") : Promise.resolve({ data: [] as any[], error: null }),
    supabase.from("variant_option_values").select("variant_id,option_value_id").in("variant_id", product.variants.map((variant: any) => variant.id)),
  ]);
  if (optionValuesError || variantLinksError) notFound();
  const valuesByOption = new Map<string, any[]>();
  for (const value of optionValues ?? []) valuesByOption.set(value.option_id, [...(valuesByOption.get(value.option_id) ?? []), value]);
  const idsByVariant = new Map<string, string[]>();
  for (const link of variantLinks ?? []) idsByVariant.set(link.variant_id, [...(idsByVariant.get(link.variant_id) ?? []), link.option_value_id]);
  const purchaseVariants = product.variants.map((variant: any) => ({ ...variant, option_value_ids: idsByVariant.get(variant.id) ?? [] }));
  const purchaseOptions = (options ?? []).map((option: any) => ({ ...option, values: valuesByOption.get(option.id) ?? [] }));
  const primaryImage = product.images?.find((image: any) => image.is_primary) ?? product.images?.[0];
  const phone = store.whatsapp_number.replace(/\D/g, "");
  return <>
    <StorefrontAnalytics slug={slug} eventType="product_view" productSlug={product.slug} />
    <section className="storefront-hero storefront-hero-compact"><div className="wrap storefront-wrap"><div className="storefront-topbar"><Link className="storefront-brand" href={`/store/${slug}/`}><BrandMark size={42} /><span>{store.name}</span></Link><StoreCartLink /></div></div></section>
    <section className="section"><div className="wrap"><Link className="back-link" href={`/store/${slug}/`}><IconArrowLeft /> Back to catalogue</Link><div className={`product-public-layout product-template-${product.storefront_template ?? "standard"}`}><div className="product-public-media"><div className="product-public-art">{primaryImage?.image_url ? primaryImage.media_type === "video" ? <video src={primaryImage.image_url} controls playsInline preload="metadata" aria-label={`${product.name} product video`} /> : <Image src={primaryImage.image_url} alt={primaryImage.alt_text || `${product.name} product image`} fill priority sizes="(max-width: 960px) 100vw, 45vw" /> : <IconPackage />}<span className="storefront-live"><IconShield /> Available</span></div>{product.images?.length > 1 && <div className="product-public-gallery" aria-label="Product media">{product.images.map((image: any) => <div className="product-public-thumb" key={image.id}>{image.media_type === "video" ? <video src={image.image_url} muted playsInline preload="metadata" aria-label={`${product.name} product video thumbnail`} /> : <Image src={image.image_url} alt={image.alt_text || `${product.name} product image`} fill sizes="96px" />}</div>)}</div>}</div><div className="product-public-copy"><span className="eyebrow">{product.product_type} product</span><h1 className="h-lg">{product.name}</h1>{product.description && <p className="lead">{product.description}</p>}{attributes?.length ? <dl className="public-attributes">{attributes.map((attribute: any) => <div key={attribute.id}><dt>{attribute.key}</dt><dd>{attribute.value}</dd></div>)}</dl> : null}{product.size_chart?.length ? <details className="public-size-chart"><summary>Size chart</summary><div className="public-size-chart-table"><table><thead><tr><th>Size</th>{Object.keys(product.size_chart[0]?.measurements ?? {}).map((key) => <th key={key}>{key}</th>)}</tr></thead><tbody>{product.size_chart.map((row: any) => <tr key={row.label}><th>{row.label}</th>{Object.keys(product.size_chart[0]?.measurements ?? {}).map((key) => <td key={key}>{row.measurements?.[key] ?? "—"}</td>)}</tr>)}</tbody></table></div></details> : null}<ProductPurchaseCard slug={slug} product={{ id: product.id, slug: product.slug, name: product.name, product_type: product.product_type, inventory_tracking: product.inventory_tracking }} options={purchaseOptions} variants={purchaseVariants} inputFields={(fields ?? []) as any[]} ctaAction={product.cta_action ?? "add_to_cart"} whatsappNumber={phone} /><TrackedWhatsAppLink slug={slug} productSlug={product.slug} className="read-more product-question" href={`https://wa.me/${phone}?text=${encodeURIComponent(`Hi, I have a question about ${product.name}.`)}`}><IconMessage /> Ask the seller a question</TrackedWhatsAppLink></div></div></div></section>
    <section className="section-tight"><div className="wrap"><div className="public-trust"><span><IconCheck /> Server-checked prices</span><span><IconCheck /> No stock reserved in cart</span><span><IconCheck /> You press Send in WhatsApp</span></div></div></section>
  </>;
}
