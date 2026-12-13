import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { BrandMark, IconMessage, IconPackage, IconShield } from "@/components/Icons";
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
  const { data: store, error } = await supabase.from("stores").select("name,business_name,description,slug,whatsapp_number,lifecycle_status,is_published").eq("slug", slug.toLowerCase()).eq("lifecycle_status", "published").eq("is_published", true).maybeSingle();
  if (error || !store) notFound();
  return <>
    <section className="storefront-hero"><div className="wrap storefront-wrap"><div className="storefront-brand"><BrandMark size={50} /><div><span className="eyebrow">Storefront</span><h1 className="h-lg">{store.name}</h1></div></div><p className="lead">{store.description || `Welcome to ${store.name}. Browse our collection and message us on WhatsApp to place an order.`}</p><span className="storefront-live"><IconShield /> Published BEEVO store</span></div></section>
    <section className="section"><div className="wrap storefront-empty"><div className="feat-icon"><IconPackage /></div><h2 className="h-md">Your catalogue is on its way.</h2><p className="lead">This store is published, but its catalogue has not been added yet. The seller can add products from the dashboard.</p><a className="btn btn-dark" href={`https://wa.me/${store.whatsapp_number.replace(/\D/g, "")}`}><IconMessage /> Message on WhatsApp</a></div></section>
    <section className="section-tight"><div className="wrap center"><Link className="read-more" href="/">Create your own store with BEEVO</Link></div></section>
  </>;
}
