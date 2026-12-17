import type { Metadata } from "next";
import { SellerStoreOverview } from "@/components/seller/SellerStore";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Store" };
export default async function StorePage() { await guardActiveSeller("/dashboard/store/"); return <SellerStoreOverview />; }
