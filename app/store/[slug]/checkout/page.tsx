import type { Metadata } from "next";
import Link from "next/link";
import CheckoutForm from "@/components/CheckoutForm";
import { IconArrowLeft } from "@/components/Icons";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };
type Props = { params: Promise<{ slug: string }> };

export default async function CheckoutPage({ params }: Props) {
  const { slug } = await params;
  return <section className="section storefront-page"><div className="wrap"><Link className="back-link" href={`/store/${slug}/cart/`}><IconArrowLeft /> Back to cart</Link><CheckoutForm /></div></section>;
}
