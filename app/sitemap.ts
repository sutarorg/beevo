import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { BLOG_POSTS } from "@/lib/content";

const ROUTES = ["/", "/online-store-builder/", "/whatsapp-store-builder/", "/for-instagram-sellers/", "/for-small-business/", "/sell-clothes-online/", "/sell-jewellery-online/", "/sell-digital-products-online/", "/features/", "/pricing/", "/how-it-works/", "/faq/", "/about/", "/contact/", "/blog/", "/privacy/", "/terms/", "/refund-policy/", "/acceptable-use/", "/signup/", "/login/"];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    ...ROUTES.map((r) => ({ url: `${SITE.domain}${r}`, lastModified: now, changeFrequency: "weekly" as const, priority: r === "/" ? 1 : 0.7 })),
    ...BLOG_POSTS.map((p) => ({ url: `${SITE.domain}/blog/${p.slug}/`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
