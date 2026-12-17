import type { Metadata } from "next";
import { SellerProductPreview } from "@/components/seller/SellerProducts";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Product preview" };
export default async function ProductPreviewPage({ params }: Props) { const { id } = await params; await guardActiveSeller(`/dashboard/products/${id}/preview/`); return <SellerProductPreview productId={id} />; }
