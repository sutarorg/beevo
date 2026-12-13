import type { Metadata } from "next";
import Link from "next/link";
import { IconArrowRight, IconZap } from "@/components/Icons";
import Image from "next/image";
import { BLOG_POSTS } from "@/lib/content";
export const metadata: Metadata = { title: "Blog & Resources", description: "BEEVO resources for sellers: WhatsApp selling, Instagram stores and product guides." };
export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow">Resources</span><h1 className="h-xl" style={{ marginTop: 20 }}>Seller guides<br /><span className="lime">&amp; product notes.</span></h1></div></section>
    <section className="section"><div className="wrap"><div className="articles" style={{ marginTop: 0 }}>
      {BLOG_POSTS.map((p) => (<article className="card article" key={p.slug}><Image src={p.image} alt={p.imageAlt} width={640} height={360} /><div className="article-body"><span className="meta">{p.category} · Preview content</span><h3>{p.title}</h3><p>{p.excerpt}</p><Link className="read-more" href={`/blog/${p.slug}/`}>Read more <IconArrowRight /></Link></div></article>))}
    </div><p style={{ marginTop: 24, color: "var(--muted)" }}>Articles are preview content for evaluation. No fake author biographies or invented dates are published. The content model (slug, category, preview flag) is ready for the CMS in later phases.</p></div></section>
  </>);
}
