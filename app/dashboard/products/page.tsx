import type { Metadata } from "next";
import { SellerProducts } from "@/components/seller/SellerProducts";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Products" };
export default async function ProductsPage() { await guardActiveSeller("/dashboard/products/"); return <SellerProducts />; }
