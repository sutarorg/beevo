import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { formatINR } from "@/lib/format";
import { IconArrowRight, IconCheck, IconMessage, IconPackage, IconShield } from "@/components/Icons";
import TrackedWhatsAppLink from "@/components/TrackedWhatsAppLink";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Order request", robots: { index: false, follow: false } };
type Props = { params: Promise<{ slug: string; reference: string }>; searchParams: Promise<{ token?: string }> };

export default async function ConfirmationPage({ params, searchParams }: Props) {
  const { slug, reference } = await params;
  const { token } = await searchParams;
  if (!hasSupabasePublicConfig() || !token || token.length < 20) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_order_confirmation", {
    p_store_slug: slug,
    p_public_reference: reference,
    p_confirmation_token: token,
  });
  const order = Array.isArray(data) ? data[0] : data;
  if (error || !order) notFound();
  const items = Array.isArray(order.items) ? order.items : [];
  const whatsappUrl = buildWhatsAppUrl({
    storeName: order.store_name,
    publicReference: order.public_reference,
    customerName: null,
    totalPaise: Number(order.total_paise),
    items: items.map((item: any) => ({
      productName: item.productName,
      variantSku: item.variantSku,
      optionValues: item.optionValues,
      quantity: item.quantity,
      lineTotalPaise: item.lineTotalPaise,
    })),
    whatsappPhone: order.whatsapp_phone,
  }, order.whatsapp_message);
  return <section className="section confirmation-page"><div className="wrap narrow"><div className="confirmation-icon"><IconCheck /></div><span className="eyebrow">Order request created</span><h1 className="h-lg">Your request is ready to share.</h1><p className="lead">Reference <strong>{order.public_reference}</strong>. BEEVO has saved the catalogue and price snapshot. Open WhatsApp and press Send yourself; opening WhatsApp does not confirm the order.</p><div className="card confirmation-card"><div className="confirmation-card-head"><div><span className="product-category">{order.store_name}</span><h2 className="h-md">Order summary</h2></div><span className={`status status-${String(order.status).toLowerCase()}`}>{order.status}</span></div><div className="confirmation-items">{items.map((item: any, index: number) => <div key={`${item.productName}-${index}`}><span>{item.quantity} × {item.productName}{item.variantSku ? ` · ${item.variantSku}` : ""}</span><strong>{formatINR(Number(item.lineTotalPaise))}</strong></div>)}</div><div className="checkout-total"><span>Total</span><strong>{formatINR(Number(order.total_paise))}</strong></div><div className="confirmation-actions"><TrackedWhatsAppLink slug={slug} className="btn btn-dark" href={whatsappUrl} target="_blank" rel="noreferrer"><IconMessage /> Open WhatsApp</TrackedWhatsAppLink><Link className="btn btn-ghost" href={`/store/${slug}/`}>Back to store <IconArrowRight /></Link></div><p className="checkout-legal"><IconShield /> Seller confirmation, availability and any next steps happen separately in WhatsApp.</p></div><p className="workspace-note"><IconPackage /> Keep this private confirmation link if you need to return to the snapshot.</p></div></section>;
}
