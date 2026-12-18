import type { Metadata } from "next";
import SellerAnalytics from "@/components/seller/SellerInsights";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Conversion analytics" };
export default async function ConversionAnalyticsPage() { await guardActiveSeller("/dashboard/analytics/conversion/"); return <SellerAnalytics mode="conversion" />; }
