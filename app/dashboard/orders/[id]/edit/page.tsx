import type { Metadata } from "next";
import { SellerOrderEdit } from "@/components/seller/SellerOrders";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Edit order" };
export default async function OrderEditPage({ params }: Props) { const { id } = await params; await guardActiveSeller(`/dashboard/orders/${id}/edit/`); return <SellerOrderEdit orderId={id} />; }
