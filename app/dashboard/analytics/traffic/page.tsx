import type { Metadata } from "next";
import SellerAnalytics from "@/components/seller/SellerInsights";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Traffic analytics" };
export default async function TrafficAnalyticsPage() { await guardActiveSeller("/dashboard/analytics/traffic/"); return <SellerAnalytics mode="traffic" />; }
