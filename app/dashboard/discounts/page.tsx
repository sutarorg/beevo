import type { Metadata } from "next";
import { SellerDiscounts } from "@/components/seller/SellerCommerce";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Discounts" };
export default async function DiscountsPage() { await guardActiveSeller("/dashboard/discounts/"); return <SellerDiscounts />; }
