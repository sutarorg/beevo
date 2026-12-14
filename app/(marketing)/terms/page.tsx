import type { Metadata } from "next";
import { IconZap } from "@/components/Icons";
export const metadata: Metadata = { title: { absolute: "Terms of Service" }, description: "Read the rules that apply to your BEEVO account, online store and paid subscription.", keywords: ["BEEVO terms of service", "seller terms", "subscription terms"] };
export default function Page() {
  return (<><section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow"><IconZap /> Legal</span><h1 className="h-xl" style={{ marginTop: 16 }}>Terms of Service</h1><p className="lead">The terms under which BEEVO provides its storefront service. Effective 2026.</p></div></section>
  <section className="section"><div className="wrap prose">
    <h2 className="h-md">The service</h2><p>BEEVO provides a hosted storefront, product catalogue, order management and WhatsApp order handoff. BEEVO is not a marketplace and does not sell products on your behalf. Each seller owns an independent storefront.</p>
    <h2 className="h-md">Your store</h2><p>You are responsible for your products, prices, descriptions, and for fulfilling orders you confirm. You must provide accurate contact and WhatsApp details, and keep your catalogue and stock information up to date.</p>
    <h2 className="h-md">Subscriptions</h2><p>Plans are ₹299 for 1 month, ₹799 for 3 months and ₹2,499 for 12 months, paid via Razorpay. There is no free plan and no free trial. All paid terms include the same product features. Renewal is manual in V1. If your subscription lapses, your storefront stops accepting new orders until you renew; your products and order history are kept.</p>
    <h2 className="h-md">Customer payments</h2><p>BEEVO does not process payments for your orders in V1. You arrange payment directly with your customers. Razorpay in BEEVO is used only for your BEEVO subscription.</p>
    <h2 className="h-md">WhatsApp handoff</h2><p>BEEVO opens WhatsApp with a pre-filled order summary. The customer reviews and sends it themselves. BEEVO does not send messages on your behalf and does not claim that opening WhatsApp means a message was delivered or read.</p>
    <h2 className="h-md">Storefront theme</h2><p>BEEVO provides exactly one default storefront theme. All sellers use the same rendering system. No theme selection or custom templates are offered in V1.</p>
    <h2 className="h-md">Liability</h2><p>BEEVO is provided as-is. We are not liable for lost sales, delivery failures, or disputes between you and your customers. Our total liability is limited to the subscription fees you paid in the 12 months before the claim.</p>
    <h2 className="h-md">Changes</h2><p>We may update these terms and will note the effective date above. Continued use after changes means you accept them.</p>
  </div></section></>);
}
