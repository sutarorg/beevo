import type { Metadata } from "next";
import { SellerStoreSettings } from "@/components/seller/SellerStore";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Shipping information" };
export default async function StoreShippingPage() { await guardActiveSeller("/dashboard/store/shipping/"); return <SellerStoreSettings section="shipping" />; }
