import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/dashboard/", "/onboarding/", "/login/", "/signup/", "/forgot-password/", "/reset-password/", "/verify-email/"] }],
    sitemap: `${SITE.domain}/sitemap.xml`,
  };
}
