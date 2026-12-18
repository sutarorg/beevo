import type { Metadata } from "next";
import { SellerCategoryEdit } from "@/components/seller/SellerCommerce";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
type Props = { params: Promise<{ id: string }> };
export const metadata: Metadata = { title: "Edit category" };
export default async function CategoryEditPage({ params }: Props) { const { id } = await params; await guardActiveSeller(`/dashboard/categories/${id}/`); return <SellerCategoryEdit categoryId={id} />; }
