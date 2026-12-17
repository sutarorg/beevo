import type { Metadata } from "next";
import SellerAnalytics from "@/components/seller/SellerInsights";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Sales analytics" };
export default async function SalesAnalyticsPage() { await guardActiveSeller("/dashboard/analytics/sales/"); return <SellerAnalytics mode="sales" />; }
