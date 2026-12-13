import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  trailingSlash: true,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [],
  },
  async redirects() {
    return [
      { source: "/for-instagram-sellers", destination: "/use-cases/instagram-sellers/", permanent: true },
      { source: "/for-small-business", destination: "/use-cases/small-business/", permanent: true },
      { source: "/sell-clothes-online", destination: "/use-cases/clothes/", permanent: true },
      { source: "/sell-jewellery-online", destination: "/use-cases/jewellery/", permanent: true },
      { source: "/sell-digital-products-online", destination: "/use-cases/digital-products/", permanent: true },
      { source: "/online-store-builder", destination: "/features/", permanent: true },
      { source: "/whatsapp-store-builder", destination: "/how-it-works/", permanent: true },
    ];
  },
};

export default nextConfig;
