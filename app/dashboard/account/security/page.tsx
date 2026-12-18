import type { Metadata } from "next";
import { SellerAccount } from "@/components/seller/SellerBillingAccount";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Account security" };
export default async function AccountSecurityPage() { await guardActiveSeller("/dashboard/account/security/"); return <SellerAccount section="security" />; }
