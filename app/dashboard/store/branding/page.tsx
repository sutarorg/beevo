import type { Metadata } from "next";
import { SellerStoreSettings } from "@/components/seller/SellerStore";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Store branding" };
export default async function StoreBrandingPage() { await guardActiveSeller("/dashboard/store/branding/"); return <SellerStoreSettings section="branding" />; }
