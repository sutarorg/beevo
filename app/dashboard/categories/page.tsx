import type { Metadata } from "next";
import { SellerCategories } from "@/components/seller/SellerCommerce";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Categories" };
export default async function CategoriesPage() { await guardActiveSeller("/dashboard/categories/"); return <SellerCategories />; }
