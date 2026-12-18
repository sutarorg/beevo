import type { Metadata } from "next";
import { SellerDiscountForm } from "@/components/seller/SellerCommerce";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "New discount" };
export default async function NewDiscountPage() { await guardActiveSeller("/dashboard/discounts/new/"); return <SellerDiscountForm />; }
