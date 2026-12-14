import type { Metadata } from "next";
import Link from "next/link";
import { StoreCartSummary } from "@/components/StorefrontCart";
import { IconArrowLeft, IconBag } from "@/components/Icons";

export const metadata: Metadata = { title: "Cart", robots: { index: false, follow: false } };
type Props = { params: Promise<{ slug: string }> };

export default async function CartPage({ params }: Props) {
  const { slug } = await params;
  return <section className="section storefront-page"><div className="wrap"><Link className="back-link" href={`/store/${slug}/`}><IconArrowLeft /> Continue shopping</Link><div className="store-page-heading"><span className="eyebrow"><IconBag /> Your cart</span><h1 className="h-lg">Review your items</h1><p className="lead">Cart contents stay in this browser. Prices and availability are checked again on the server at checkout.</p></div><StoreCartSummary checkoutHref={`/store/${slug}/checkout/`} /></div></section>;
}
