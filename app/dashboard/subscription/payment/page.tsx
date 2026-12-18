import type { Metadata } from "next";
import SellerSubscription from "@/components/seller/SellerBillingAccount";
import { requireVerifiedSeller } from "@/lib/server/seller-access";
export const metadata: Metadata = { title: "Subscription payment" };
export default async function SubscriptionPaymentPage() { await requireVerifiedSeller("/dashboard/subscription/payment/"); return <SellerSubscription view="payment" />; }
