import Link from "next/link";
import Image from "next/image";
import { Pricing, Faq, CtaPanel } from "@/components/Sections";
import { IconArrowRight, IconZap } from "@/components/Icons";

export type LandingProps = {
  eyebrow: string; h1: React.ReactNode; lead: string; img: string; alt: string;
  paras: string[]; checks: string[]; limits: string;
};

export default function Landing({ eyebrow, h1, lead, img, alt, paras, checks, limits }: LandingProps) {
  return (
    <>
      <section className="hero"><div className="wrap hero-grid">
        <div><span className="eyebrow"><IconZap />{eyebrow}</span>
          <h1 className="h-xl" style={{ marginTop: 20 }}>{h1}</h1>
          <p className="lead" style={{ marginTop: 16, maxWidth: 520 }}>{lead}</p>
          <div className="hero-ctas"><Link className="btn btn-lime" href="/signup/">Create your store <IconArrowRight /></Link><Link className="btn btn-outline" href="/pricing/">See pricing</Link></div>
        </div>
        <Image src={img} alt={alt} width={640} height={400} style={{ borderRadius: 24, aspectRatio: "16/10", objectFit: "cover", width: "100%" }} />
      </div></section>
      <section className="section"><div className="wrap prose">
        {paras.map((p, i) => <p key={i}>{p}</p>)}
        <h2 className="h-md">What you get</h2>
        <ul className="check">{checks.map((c) => <li key={c}>{c}</li>)}</ul>
        <h2 className="h-md">Honest limits</h2>
        <p>{limits}</p>
      </div></section>
      <Pricing /><Faq /><CtaPanel />
    </>
  );
}
