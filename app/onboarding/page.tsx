import type { Metadata } from "next";
import { redirect } from "next/navigation";
import OnboardingForm from "@/components/OnboardingForm";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Set up your store", description: "Finish your BEEVO seller onboarding.", robots: { index: false, follow: false } };
export default async function Page() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user } = await getCurrentUser();
  if (!user) redirect("/login/?next=/onboarding/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  return <section className="section onboarding-section"><div className="wrap"><OnboardingForm /></div></section>;
}
