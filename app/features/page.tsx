import type { Metadata } from "next";
import Link from "next/link";
import { IconArrowRight, IconZap } from "@/components/Icons";
import { FeatureCards, Stories, Pricing, CtaPanel } from "@/components/Sections";
export const metadata: Metadata = { title: "Features", description: "BEEVO features: store creation, catalogue, variants, WhatsApp order handoff, order management and analytics." };
export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow">Features</span><h1 className="h-xl" style={{ marginTop: 20 }}>Everything you need to sell.<br /><span className="lime">Nothing you don&apos;t.</span></h1><p className="lead" style={{ marginTop: 16, maxWidth: 560 }}>Every feature below is part of the BEEVO product plan. If a capability is not listed, BEEVO does not claim it.</p><div className="hero-ctas"><Link className="btn btn-lime" href="/signup/">Create your store <IconArrowRight /></Link></div></div></section>
    <FeatureCards /><Stories /><Pricing /><CtaPanel />
  </>);
}
