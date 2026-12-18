import type { Metadata } from "next";
import { SellerOrderDetail } from "@/components/seller/SellerOrders";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Order details" };
export default async function OrderDetailPage({ params }: Props) { const { id } = await params; await guardActiveSeller(`/dashboard/orders/${id}/`); return <SellerOrderDetail orderId={id} />; }
