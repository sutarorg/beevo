import type { Metadata } from "next";
import SellerOverview from "@/components/seller/SellerOverview";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";

export const metadata: Metadata = { title: "Overview" };
export default async function DashboardPage() { await guardActiveSeller("/dashboard/"); return <SellerOverview />; }
