"use client";

import { sendStorefrontAnalytics } from "@/components/StorefrontCart";

export default function TrackedWhatsAppLink({ slug, productSlug, href, children, className, target, rel }: { slug: string; productSlug?: string; href: string; children: React.ReactNode; className?: string; target?: string; rel?: string }) {
  return <a className={className} href={href} target={target} rel={rel} onClick={() => sendStorefrontAnalytics(slug, "whatsapp_opened", productSlug)}>{children}</a>;
}
