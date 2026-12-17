import type { Metadata } from "next";
import { SellerOrders } from "@/components/seller/SellerOrders";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Orders" };
export default async function OrdersPage() { await guardActiveSeller("/dashboard/orders/"); return <SellerOrders />; }
