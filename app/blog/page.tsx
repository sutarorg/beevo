import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ARTICLES } from "@/lib/articles";
import { IconArrowRight, IconFile } from "@/components/Icons";
export const metadata: Metadata = { title: { absolute: "Blog" }, description: "Read practical guides and store builder comparisons made for Indian sellers who take orders on WhatsApp.", keywords: ["WhatsApp selling tips", "online selling guides India", "store builder comparisons"] };
export default function Page() {
  const [first, ...rest] = ARTICLES;
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow"><IconFile /> Resources</span><h1 className="h-xl" style={{ marginTop: 20 }}>Seller guides<br /><span className="lime">&amp; honest comparisons.</span></h1><p className="lead" style={{ marginTop: 14, maxWidth: 600 }}>Long-form guides for Indian WhatsApp sellers — including fair comparisons with Tradly, Dukaan, Shopify, Instamojo and WATI. Competitor details are directional; always verify on official sites.</p></div></section>
    <section className="section"><div className="wrap">
      <article className="card article" style={{ marginBottom: 22 }}>
        <div className="article-img"><Image src={first.image} alt={first.imageAlt} width={1200} height={675} /><span className="date-badge">{first.category.split(" ")[0]}<br />Guide</span></div>
        <div className="article-body"><span className="meta"><span className="cat">{first.category}</span> Featured</span><h3 style={{ fontSize: 24 }}>{first.title}</h3><p>{first.excerpt}</p><Link className="read-more" href={`/blog/${first.slug}/`}>Read more <IconArrowRight /></Link></div>
      </article>
      <div className="articles" style={{ marginTop: 0 }}>
        {rest.map((p) => (<article className="card article" key={p.slug}><div className="article-img"><Image src={p.image} alt={p.imageAlt} width={640} height={360} /><span className="date-badge">{p.category.split(" ")[0]}<br />Guide</span></div><div className="article-body"><span className="meta"><span className="cat">{p.category}</span></span><h3>{p.title}</h3><p>{p.excerpt}</p><Link className="read-more" href={`/blog/${p.slug}/`}>Read more <IconArrowRight /></Link></div></article>))}
      </div>
    </div></section>
  </>);
}
