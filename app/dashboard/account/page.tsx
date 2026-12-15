import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { createSignedMediaUrl } from "@/lib/server/media-storage";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import ProfileForm from "@/components/ProfileForm";
import { IconArrowRight, IconShield, IconZap } from "@/components/Icons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Account settings", description: "Manage your BEEVO seller profile.", robots: { index: false, follow: false } };

export default async function Page() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user, supabase } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/account/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  let { data: profile, error: profileError } = await supabase.from("profiles").select("full_name,whatsapp_number,avatar_storage_bucket,avatar_storage_path").eq("id", user.id).maybeSingle();
  if (profileError) {
    const legacy = await supabase.from("profiles").select("full_name,whatsapp_number").eq("id", user.id).maybeSingle();
    profile = legacy.data ? { ...legacy.data, avatar_storage_bucket: null, avatar_storage_path: null } : null;
    profileError = legacy.error;
  }
  let avatarUrl: string | null = null;
  if (!profileError && profile?.avatar_storage_bucket && profile.avatar_storage_path) {
    try { avatarUrl = await createSignedMediaUrl(supabase, profile.avatar_storage_bucket, profile.avatar_storage_path, 900); } catch { avatarUrl = null; }
  }
  return <section className="section auth-section"><div className="wrap account-page"><div className="account-page-head"><div><span className="eyebrow"><IconZap /> Account settings</span><h1 className="h-lg" style={{ marginTop: 16 }}>Your seller profile</h1><p className="lead">Keep your contact details current. Your email is managed by Supabase Auth.</p></div><Link className="btn btn-ghost" href="/dashboard/"><IconArrowRight /> Back to dashboard</Link></div><div className="account-grid"><div className="card auth-card"><ProfileForm initialName={profile?.full_name ?? ""} initialWhatsapp={profile?.whatsapp_number ?? ""} initialAvatarUrl={avatarUrl} /></div><aside className="card account-security"><IconShield /><h2 className="h-md">Account security</h2><dl className="account-list"><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Verified</dt><dd>{user.email_confirmed_at ? "Yes" : "Not yet"}</dd></div></dl><p>To change your password, use the password recovery flow from the login page.</p><Link className="read-more" href="/forgot-password/">Reset password <IconArrowRight /></Link></aside></div></div></section>;
}
