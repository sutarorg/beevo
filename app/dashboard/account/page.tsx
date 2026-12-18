import type { Metadata } from "next";
import { SellerAccount } from "@/components/seller/SellerBillingAccount";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Account" };
export default async function AccountPage() { await guardActiveSeller("/dashboard/account/"); return <SellerAccount section="profile" />; }
