import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ARTICLES } from "@/lib/articles";
import ArticleView from "@/components/Article";

const ARTICLE_SEO = {
  "tradly-vs-beevo": {
    title: "Tradly vs BEEVO for Indian WhatsApp Sellers",
    description: "Compare Tradly and BEEVO on pricing, themes and WhatsApp ordering before choosing your store builder.",
    keywords: ["Tradly vs BEEVO", "Tradly comparison", "WhatsApp store builder India"],
  },
  "dukaan-vs-beevo": {
    title: "Dukaan vs BEEVO Comparison for Indian Sellers",
    description: "Compare Dukaan and BEEVO on storefronts, WhatsApp orders and pricing to find the better fit for your business.",
    keywords: ["Dukaan vs BEEVO", "Dukaan alternative", "online store app India"],
  },
  "shopify-vs-beevo": {
    title: "Shopify vs BEEVO and Which One You Really Need",
    description: "Find out whether your business needs a full global platform like Shopify or a focused WhatsApp store like BEEVO.",
    keywords: ["Shopify vs BEEVO", "Shopify alternative India", "simple online store"],
  },
  "best-tradly-alternatives-india": {
    title: "Best Tradly Alternatives for Small Businesses in India",
    description: "Compare Tradly alternatives by WhatsApp order flow, total cost, theme options and renewal terms.",
    keywords: ["Tradly alternatives India", "apps like Tradly", "store builder for small business"],
  },
  "best-online-store-builders-whatsapp-sellers-india": {
    title: "Best Online Store Builders for WhatsApp Sellers in India",
    description: "Learn what to look for in a store builder and how to choose the right one for your WhatsApp business.",
    keywords: ["best online store builder India", "WhatsApp store builder 2026", "ecommerce for WhatsApp sellers"],
  },
  "instamojo-vs-beevo": {
    title: "Instamojo vs BEEVO for Online Selling in India",
    description: "Compare a payments focused platform with a WhatsApp focused store and choose what suits the way you sell.",
    keywords: ["Instamojo vs BEEVO", "Instamojo alternative", "payments vs WhatsApp selling"],
  },
  "beevo-vs-wati": {
    title: "BEEVO vs WATI for Selling on WhatsApp",
    description: "Understand the difference between a storefront builder and a WhatsApp messaging platform and when you may need both.",
    keywords: ["BEEVO vs WATI", "WATI comparison", "WhatsApp automation vs online store"],
  },
  "how-to-create-online-store-whatsapp-orders": {
    title: "How to Create an Online Store With WhatsApp Orders",
    description: "Follow simple steps to build your store, add products, share the link and receive structured orders on WhatsApp.",
    keywords: ["create online store WhatsApp", "how to take orders on WhatsApp", "make a selling website"],
  },
  "whatsapp-order-handoff-explained": {
    title: "How WhatsApp Order Handoff Works on BEEVO",
    description: "See how BEEVO prepares an order message in WhatsApp for your customer to review and send.",
    keywords: ["WhatsApp order handoff", "WhatsApp checkout explained", "order message on WhatsApp"],
  },
  "instagram-sellers-store-link": {
    title: "Instagram Bio Store Link Checklist for Sellers",
    description: "Use this checklist to turn your Instagram bio link into a proper store that can take orders.",
    keywords: ["Instagram bio link store", "store link checklist", "Instagram selling tips India"],
  },
} as const;

export function generateStaticParams() { return ARTICLES.map((p) => ({ slug: p.slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params; const p = ARTICLES.find((x) => x.slug === slug);
  if (!p) return { title: "Article not found" };
  const seo = ARTICLE_SEO[p.slug as keyof typeof ARTICLE_SEO] ?? { title: p.title, description: p.excerpt, keywords: p.keywords };
  return {
    title: { absolute: seo.title },
    description: seo.description,
    keywords: [...seo.keywords],
    openGraph: { title: seo.title, description: seo.description, images: [p.image], type: "article" },
    alternates: { canonical: `/blog/${p.slug}/` },
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const p = ARTICLES.find((x) => x.slug === slug);
  if (!p) notFound();
  const related = ARTICLES.filter((x) => x.slug !== slug && x.category === p.category).concat(ARTICLES.filter((x) => x.slug !== slug && x.category !== p.category)).slice(0, 2);
  return <ArticleView article={p} related={related} />;
}
