import Link from "next/link";
import Image from "next/image";
import type { Article } from "@/lib/articles";
import { IconArrowRight, IconCheck, IconShield } from "@/components/Icons";
import { SITE } from "@/lib/site";

export default function ArticleView({ article, related }: { article: Article; related: Article[] }) {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: article.faq.map((f) => ({
      "@type": "Question", name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.excerpt,
    image: `${SITE.domain}${article.image}`,
    author: { "@type": "Organization", name: "BEEVO", url: SITE.domain },
    publisher: { "@type": "Organization", name: "BEEVO", url: SITE.domain },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <section className="hero">
        <div className="wrap" style={{ padding: "56px 0" }}>
          <span className="eyebrow">{article.category}</span>
          <h1 className="h-lg" style={{ marginTop: 16, maxWidth: 820 }}>{article.title}</h1>
          <p className="lead" style={{ maxWidth: 720 }}>{article.excerpt}</p>
        </div>
      </section>
      <section className="section">
        <div className="wrap prose">
          <Image src={article.image} alt={article.imageAlt} width={800} height={450} style={{ borderRadius: 22, width: "100%", aspectRatio: "16/9", objectFit: "cover" }} />
          <div style={{ marginTop: 28 }}>
            {article.blocks.map((b, i) => {
              if (b.type === "h2") return <h2 key={i} className="h-md">{b.text}</h2>;
              if (b.type === "list") return <ul key={i} className="check">{b.items.map((it) => <li key={it}>{it}</li>)}</ul>;
              if (b.type === "callout") return <p key={i} style={{ background: "var(--lime-soft)", border: "1px solid #D8EFC0", borderRadius: 14, padding: "14px 18px", fontSize: 14.5 }}><b>Note:</b> {b.text}</p>;
              if (b.type === "table") return (
                <div key={i} style={{ overflowX: "auto", margin: "18px 0" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, minWidth: 520 }}>
                    <thead><tr>{b.head.map((h) => <th key={h} style={{ textAlign: "left", padding: "10px 12px", background: "var(--green-900)", color: "#fff", fontSize: 13 }}>{h}</th>)}</tr></thead>
                    <tbody>{b.rows.map((r, ri) => <tr key={ri} style={{ background: ri % 2 ? "var(--bg-soft)" : "#fff" }}>{r.map((c, ci) => <td key={ci} style={{ padding: "10px 12px", borderBottom: "1px solid var(--line)", verticalAlign: "top" }}>{c}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              );
              return <p key={i}>{b.text}</p>;
            })}
          </div>
          <h2 className="h-md">Frequently asked questions</h2>
          <div className="faq">
            {article.faq.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
          </div>
          <p style={{ marginTop: 32, display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link className="btn btn-lime" href="/signup/">Create your store <IconArrowRight /></Link>
            <Link className="btn btn-ghost" href="/blog/">All articles</Link>
          </p>
          <p style={{ fontSize: 13, color: "var(--muted)", display: "flex", gap: 6, alignItems: "center" }}><IconShield width={14} height={14} /> BEEVO facts in this article are current as of writing. Competitor details should be verified on official sites.</p>
        </div>
      </section>
      {related.length > 0 && (
        <section className="section" style={{ background: "var(--bg-soft)" }}>
          <div className="wrap">
            <div className="center"><span className="eyebrow"><IconCheck /> Keep reading</span><h2 className="h-lg" style={{ marginTop: 14 }}>Related articles</h2></div>
            <div className="articles">
              {related.map((r) => (
                <article className="card article" key={r.slug}>
                  <div className="article-img"><Image src={r.image} alt={r.imageAlt} width={640} height={360} /><span className="date-badge">{r.category.split(" ")[0]}<br />Guide</span></div>
                  <div className="article-body"><span className="meta"><span className="cat">{r.category}</span></span><h3>{r.title}</h3><p>{r.excerpt}</p><Link className="read-more" href={`/blog/${r.slug}/`}>Read more <IconArrowRight /></Link></div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
