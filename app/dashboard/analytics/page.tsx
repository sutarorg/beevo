import type { Metadata } from "next";
import SellerAnalytics from "@/components/seller/SellerInsights";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Analytics" };
export default async function AnalyticsPage() { await guardActiveSeller("/dashboard/analytics/"); return <SellerAnalytics mode="overview" />; }
