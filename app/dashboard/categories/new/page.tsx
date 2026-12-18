import type { Metadata } from "next";
import { SellerCategories } from "@/components/seller/SellerCommerce";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "New category" };
export default async function NewCategoryPage() { await guardActiveSeller("/dashboard/categories/new/"); return <SellerCategories />; }
