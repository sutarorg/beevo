import type { Metadata } from "next";
import SellerSubscription from "@/components/seller/SellerBillingAccount";
import { requireVerifiedSeller } from "@/lib/server/seller-access";
export const metadata: Metadata = { title: "Renew subscription" };
export default async function SubscriptionRenewPage() { await requireVerifiedSeller("/dashboard/subscription/renew/"); return <SellerSubscription view="renew" />; }
