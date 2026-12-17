import type { Metadata } from "next";
import { SellerAccount } from "@/components/seller/SellerBillingAccount";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Notifications" };
export default async function AccountNotificationsPage() { await guardActiveSeller("/dashboard/account/notifications/"); return <SellerAccount section="notifications" />; }
