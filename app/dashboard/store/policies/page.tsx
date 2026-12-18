import type { Metadata } from "next";
import { SellerStoreSettings } from "@/components/seller/SellerStore";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Store policies" };
export default async function StorePoliciesPage() { await guardActiveSeller("/dashboard/store/policies/"); return <SellerStoreSettings section="policies" />; }
