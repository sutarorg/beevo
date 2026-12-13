"use client";

import { useEffect } from "react";
import { sendStorefrontAnalytics } from "@/components/StorefrontCart";

export default function StorefrontAnalytics({ slug, eventType = "store_view", productSlug }: { slug: string; eventType?: string; productSlug?: string }) {
  useEffect(() => {
    sendStorefrontAnalytics(slug, eventType, productSlug);
  }, [eventType, productSlug, slug]);
  return null;
}
