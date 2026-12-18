import type { Metadata } from "next";
import { SellerProductForm } from "@/components/seller/SellerProducts";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Edit product" };
export default async function ProductEditPage({ params }: Props) { const { id } = await params; await guardActiveSeller(`/dashboard/products/${id}/`); return <SellerProductForm productId={id} />; }
