import type { Metadata } from "next";
import { SellerDiscountUsage } from "@/components/seller/SellerCommerce";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Discount usage" };
export default async function DiscountUsagePage({ params }: Props) { const { id } = await params; await guardActiveSeller(`/dashboard/discounts/${id}/usage/`); return <SellerDiscountUsage discountId={id} />; }
