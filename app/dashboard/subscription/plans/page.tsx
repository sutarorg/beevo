import type { Metadata } from "next";
import SellerSubscription from "@/components/seller/SellerBillingAccount";
import { requireVerifiedSeller } from "@/lib/server/seller-access";
export const metadata: Metadata = { title: "Subscription plans" };
export default async function SubscriptionPlansPage() { await requireVerifiedSeller("/dashboard/subscription/plans/"); return <SellerSubscription view="plans" />; }
