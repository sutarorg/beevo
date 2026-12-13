import type { Metadata } from "next";
import Link from "next/link";
import { CtaPanel } from "@/components/Sections";
export const metadata: Metadata = { title: "About BEEVO", description: "BEEVO is a WhatsApp-first online-store builder for Indian small businesses, sellers and creators." };
export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow">About</span><h1 className="h-xl" style={{ marginTop: 20 }}>Built for how India<br /><span className="lime">already sells.</span></h1></div></section>
    <section className="section"><div className="wrap prose">
      <p>BEEVO is a WhatsApp-first online-store builder for Indian small businesses, independent sellers, creators and Instagram sellers. Each seller owns an independent storefront — BEEVO is not a marketplace.</p>
      <p>Our founding belief is simple: customers already trust WhatsApp conversations. A store should make those conversations easier to browse and order from, not replace them with a new app.</p>
      <h2 className="h-md">Our fixed rules</h2>
      <ul className="check"><li>Exactly one default storefront theme for every seller</li><li>Simple paid plans: ₹299 / ₹799 / ₹2,499 — no free plan, no trial</li><li>Razorpay only for BEEVO subscriptions, never for seller orders</li><li>Orders handed off through WhatsApp; the customer presses send</li></ul>
      <p style={{ marginTop: 24 }}><Link className="btn btn-dark" href="/contact/">Contact us</Link> <Link className="btn btn-ghost" href="/signup/">Create your store</Link></p>
    </div></section><CtaPanel />
  </>);
}
