import type { Metadata } from "next";
import { SellerStorePreview } from "@/components/seller/SellerStore";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Store preview" };
export default async function StorePreviewPage() { await guardActiveSeller("/dashboard/store/preview/"); return <SellerStorePreview />; }
