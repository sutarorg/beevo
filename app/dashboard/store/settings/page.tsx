import type { Metadata } from "next";
import { SellerStoreSettings } from "@/components/seller/SellerStore";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Store settings" };
export default async function StoreSettingsPage() { await guardActiveSeller("/dashboard/store/settings/"); return <SellerStoreSettings section="settings" />; }
