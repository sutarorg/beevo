import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { ARTICLES } from "@/lib/articles";

const ROUTES = [
  "/", "/features/", "/how-it-works/", "/use-cases/", "/use-cases/instagram-sellers/",
  "/use-cases/small-business/", "/use-cases/clothes/", "/use-cases/jewellery/",
  "/use-cases/digital-products/", "/pricing/", "/faq/", "/about/", "/contact/",
  "/blog/", "/privacy/", "/terms/", "/refund-policy/", "/acceptable-use/",
  "/signup/", "/login/",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    ...ROUTES.map((r) => ({ url: `${SITE.domain}${r}`, lastModified: now, changeFrequency: "weekly" as const, priority: r === "/" ? 1 : 0.7 })),
    ...ARTICLES.map((p) => ({ url: `${SITE.domain}/blog/${p.slug}/`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
