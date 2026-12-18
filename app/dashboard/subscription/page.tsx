import type { Metadata } from "next";
import SellerSubscription from "@/components/seller/SellerBillingAccount";
import { requireVerifiedSeller } from "@/lib/server/seller-access";
type Props = { searchParams: Promise<{ result?: string }> };
export const metadata: Metadata = { title: "Subscription" };
export default async function SubscriptionPage({ searchParams }: Props) { await requireVerifiedSeller("/dashboard/subscription/"); const { result } = await searchParams; return <SellerSubscription view="overview" result={result} />; }
