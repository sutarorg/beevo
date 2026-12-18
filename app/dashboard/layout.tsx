import type { Metadata } from "next";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import SellerShell from "@/components/seller/SellerShell";
import { requireVerifiedSeller } from "@/lib/server/seller-access";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { default: "Seller workspace · BEEVO", template: "%s · BEEVO seller workspace" }, robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  await requireVerifiedSeller("/dashboard/");
  return <SellerShell>{children}</SellerShell>;
}
