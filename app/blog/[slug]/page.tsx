import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ARTICLES } from "@/lib/articles";
import ArticleView from "@/components/Article";

export function generateStaticParams() { return ARTICLES.map((p) => ({ slug: p.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const p = ARTICLES.find((x) => x.slug === slug);
  if (!p) return { title: "Article not found" };
  return {
    title: p.title,
    description: p.excerpt,
    keywords: p.keywords,
    openGraph: { title: p.title, description: p.excerpt, images: [p.image], type: "article" },
    alternates: { canonical: `/blog/${p.slug}/` },
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const p = ARTICLES.find((x) => x.slug === slug);
  if (!p) notFound();
  const related = ARTICLES.filter((x) => x.slug !== slug && x.category === p.category).concat(ARTICLES.filter((x) => x.slug !== slug && x.category !== p.category)).slice(0, 2);
  return <ArticleView article={p} related={related} />;
}
