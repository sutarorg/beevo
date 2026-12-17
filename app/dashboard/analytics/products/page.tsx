import type { Metadata } from "next";
import SellerAnalytics from "@/components/seller/SellerInsights";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Product analytics" };
export default async function ProductAnalyticsPage() { await guardActiveSeller("/dashboard/analytics/products/"); return <SellerAnalytics mode="products" />; }
