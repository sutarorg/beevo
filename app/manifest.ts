import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BEEVO",
    short_name: "BEEVO",
    description: SITE.tagline,
    start_url: "/",
    display: "standalone",
    background_color: "#f7faf3",
    theme_color: "#0b3d2e",
    lang: "en-IN",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
