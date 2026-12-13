import Link from "next/link";
import Image from "next/image";
import { Pricing, CtaPanel } from "@/components/Sections";
import { IconArrowRight, IconCheck, IconZap } from "@/components/Icons";

export type UseCaseProps = {
  eyebrow: string; h1: React.ReactNode; lead: string; img: string; alt: string;
  painsTitle: string; pains: string[];
  stepsTitle: string; steps: { t: string; d: string }[];
  checksTitle: string; checks: string[];
  faq: { q: string; a: string }[];
  limits: string;
};

export default function UseCase({ eyebrow, h1, lead, img, alt, painsTitle, pains, stepsTitle, steps, checksTitle, checks, faq, limits }: UseCaseProps) {
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <span className="eyebrow"><IconZap />{eyebrow}</span>
            <h1 className="h-xl" style={{ marginTop: 20 }}>{h1}</h1>
            <p className="lead" style={{ marginTop: 14, maxWidth: 520 }}>{lead}</p>
            <div className="hero-ctas">
              <Link className="btn btn-lime" href="/signup/">Create your store <IconArrowRight /></Link>
              <Link className="btn btn-outline" href="/pricing/">See pricing</Link>
            </div>
          </div>
          <Image src={img} alt={alt} width={640} height={496} style={{ borderRadius: 22, aspectRatio: "4/3.1", objectFit: "cover", width: "100%", boxShadow: "var(--shadow-md)" }} />
        </div>
      </section>

      <section className="section"><div className="wrap prose">
        <h2 className="h-md">{painsTitle}</h2>
        <ul className="check">{pains.map((p) => <li key={p}>{p}</li>)}</ul>
        <h2 className="h-md">{stepsTitle}</h2>
        <ol style={{ paddingLeft: 20, display: "grid", gap: 10 }}>
          {steps.map((s, i) => <li key={s.t}><b>Step {i + 1} — {s.t}.</b> {s.d}</li>)}
        </ol>
        <h2 className="h-md">{checksTitle}</h2>
        <ul className="check">{checks.map((c) => <li key={c}>{c}</li>)}</ul>
        <h2 className="h-md">Honest limits</h2>
        <p>{limits}</p>
      </div></section>

      <section className="section" style={{ background: "var(--bg-soft)" }}>
        <div className="wrap prose" style={{ margin: "0 auto" }}>
          <div className="center"><span className="eyebrow"><IconCheck /> FAQ</span><h2 className="h-lg" style={{ marginTop: 14 }}>Common questions</h2></div>
          <div className="faq" style={{ marginTop: 28 }}>
            {faq.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
        </div>
      </section>
      <Pricing /><CtaPanel />
    </>
  );
}
