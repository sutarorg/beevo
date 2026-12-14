import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { CtaPanel } from "@/components/Sections";
import { IconArrowRight, IconZap, IconShield, IconMessage, IconLayers } from "@/components/Icons";

export const metadata: Metadata = { title: { absolute: "About" }, description: "Learn why BEEVO helps independent Indian sellers turn WhatsApp conversations into organised orders through their own store.", keywords: ["about BEEVO", "Indian store builder", "WhatsApp commerce India"] };

export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow"><IconZap /> About</span><h1 className="h-xl" style={{ marginTop: 20 }}>Built for how India<br /><span className="lime">already sells.</span></h1><p className="lead" style={{ marginTop: 14, maxWidth: 600 }}>BEEVO is a WhatsApp-first online-store builder for Indian small businesses, independent sellers, creators and Instagram sellers.</p></div></section>
    <section className="section"><div className="wrap split">
      <Image src="/images/hero-seller.jpg" alt="Indian boutique owner holding a smartphone in her store" width={640} height={496} style={{ borderRadius: 22, aspectRatio: "4/3.1", objectFit: "cover", width: "100%" }} />
      <div>
        <h2 className="h-lg">Our founding belief</h2>
        <p className="lead">Customers already trust WhatsApp conversations. A store should make those conversations easier to browse and order from — not replace them with a new app, a new login, or a checkout that pretends a chat window opening means a message was delivered.</p>
        <p className="lead">Each seller owns an independent storefront. BEEVO is not a marketplace: your customers are yours, your revenue is yours, and your store link is yours.</p>
      </div>
    </div></section>
    <section className="section" style={{ background: "var(--bg-soft)" }}><div className="wrap">
      <div className="center"><span className="eyebrow"><IconShield /> Our fixed rules</span><h2 className="h-lg" style={{ marginTop: 14 }}>Principles we do not bend</h2></div>
      <div className="feat-grid">
        <article className="card feat"><div className="feat-icon"><IconLayers /></div><h3>One default theme</h3><p>Every seller uses the same storefront rendering system. No theme gallery, no marketplace, no maintenance.</p><div className="feat-foot"><span className="num">01</span></div></article>
        <article className="card feat"><div className="feat-icon"><IconShield /></div><h3>Honest pricing</h3><p>₹299 / ₹799 / ₹2,499. No free plan, no free trial, same features on every term, manual renewal.</p><div className="feat-foot"><span className="num">02</span></div></article>
        <article className="card feat"><div className="feat-icon"><IconMessage /></div><h3>Honest WhatsApp</h3><p>The customer presses send. We never claim opening WhatsApp means a message was delivered or read.</p><div className="feat-foot"><span className="num">03</span></div></article>
      </div>
      <div className="center" style={{ marginTop: 36 }}><Link className="btn btn-dark" href="/contact/">Contact us <IconArrowRight /></Link> <Link className="btn btn-ghost" href="/signup/">Create your store</Link></div>
    </div></section>
    <CtaPanel />
  </>);
}
