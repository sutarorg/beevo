import type { Metadata } from "next";
import { SellerProductForm } from "@/components/seller/SellerProducts";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Create product" };
export default async function NewProductPage() { await guardActiveSeller("/dashboard/products/new/"); return <SellerProductForm />; }
