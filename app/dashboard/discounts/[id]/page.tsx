import type { Metadata } from "next";
import { SellerDiscountForm } from "@/components/seller/SellerCommerce";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Edit discount" };
export default async function DiscountEditPage({ params }: Props) { const { id } = await params; await guardActiveSeller(`/dashboard/discounts/${id}/`); return <SellerDiscountForm discountId={id} />; }
