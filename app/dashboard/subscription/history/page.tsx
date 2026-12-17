import type { Metadata } from "next";
import SellerSubscription from "@/components/seller/SellerBillingAccount";
import { requireVerifiedSeller } from "@/lib/server/seller-access";
export const metadata: Metadata = { title: "Subscription history" };
export default async function SubscriptionHistoryPage() { await requireVerifiedSeller("/dashboard/subscription/history/"); return <SellerSubscription view="history" />; }
