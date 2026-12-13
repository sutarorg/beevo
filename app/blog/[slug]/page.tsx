import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { BLOG_POSTS } from "@/lib/content";
export function generateStaticParams() { return BLOG_POSTS.map((p) => ({ slug: p.slug })); }
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const p = BLOG_POSTS.find((x) => x.slug === slug);
  return p ? { title: p.title, description: p.excerpt } : { title: "Article not found" };
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const p = BLOG_POSTS.find((x) => x.slug === slug);
  if (!p) notFound();
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow">{p.category}</span><h1 className="h-lg" style={{ marginTop: 16, maxWidth: 800 }}>{p.title}</h1><p className="lead">Preview article — content for evaluation, not yet published editorial.</p></div></section>
    <section className="section"><div className="wrap prose"><Image src={p.image} alt={p.imageAlt} width={800} height={450} style={{ borderRadius: 24, width: "100%", aspectRatio: "16/9", objectFit: "cover" }} />{p.body.map((b, i) => <p key={i} style={{ marginTop: 20 }}>{b}</p>)}<p style={{ marginTop: 32 }}><Link className="btn btn-dark" href="/signup/">Create your store</Link> <Link className="btn btn-ghost" href="/blog/">All articles</Link></p></div></section>
  </>);
}
