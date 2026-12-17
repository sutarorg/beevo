import type { Metadata } from "next";
import { SellerAccount } from "@/components/seller/SellerBillingAccount";
import { guardActiveSeller } from "@/lib/server/dashboard-pages";
export const metadata: Metadata = { title: "Profile photo" };
export default async function AccountPhotoPage() { await guardActiveSeller("/dashboard/account/profile-photo/"); return <SellerAccount section="profile-photo" />; }
