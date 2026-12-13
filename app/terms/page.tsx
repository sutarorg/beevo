import type { Metadata } from "next";
export const metadata: Metadata = { title: "Terms of Service", description: "The terms under which BEEVO provides its storefront service." };
export default function Page() {
  return (<><section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow">Legal</span><h1 className="h-xl" style={{ marginTop: 16 }}>Terms of Service</h1><p className="lead">The terms under which BEEVO provides its storefront service.</p></div></section>
  <section className="section"><div className="wrap prose">
    <h2 className="h-md">The service</h2><p>BEEVO provides a hosted storefront, product catalogue, order management and WhatsApp order handoff. BEEVO is not a marketplace and does not sell products on your behalf.</p>
    <h2 className="h-md">Your store</h2><p>You are responsible for your products, prices, descriptions, and for fulfilling orders you confirm. You must provide accurate contact and WhatsApp details.</p>
    <h2 className="h-md">Subscriptions</h2><p>Plans are ₹299/1 month, ₹799/3 months and ₹2,499/12 months, paid via Razorpay. Renewal is manual in V1. If your subscription lapses, your storefront stops accepting new orders until renewal.</p>
    <h2 className="h-md">Customer payments</h2><p>BEEVO does not process payments for your orders in V1. You arrange payment directly with your customers.</p>
    <h2 className="h-md">Liability</h2><p>BEEVO is provided as-is. We are not liable for lost sales, delivery failures, or disputes between you and your customers.</p>
    <p style={{ color: "var(--muted)", fontSize: 13 }}><em>Phase 1 draft — to be reviewed by an authorised person before production publication.</em></p>
  </div></section></>);
}
