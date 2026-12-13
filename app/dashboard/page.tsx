import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import LogoutButton from "@/components/LogoutButton";
import { IconArrowRight, IconCheck, IconPackage, IconShield, IconStore, IconZap } from "@/components/Icons";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard", description: "Manage your BEEVO store.", robots: { index: false, follow: false } };

const statusCopy: Record<string, { label: string; detail: string }> = {
  setup_incomplete: { label: "Setup incomplete", detail: "Finish onboarding before sharing your store." },
  unpublished: { label: "Unpublished", detail: "Your store is saved. Publishing requires an active verified subscription." },
  published: { label: "Published", detail: "Your store is visible to customers." },
  paused: { label: "Paused", detail: "Your store is temporarily paused." },
  subscription_expired: { label: "Subscription expired", detail: "Renew and verify payment before accepting new orders." },
  suspended: { label: "Suspended", detail: "Contact support for a review." },
};

export default async function Page() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const { user, supabase } = await getCurrentUser();
  if (!user) redirect("/login/?next=/dashboard/");
  if (!user.email_confirmed_at) redirect("/verify-email/");
  const [{ data: profile }, { data: store }] = await Promise.all([
    supabase.from("profiles").select("email,full_name,whatsapp_number").eq("id", user.id).maybeSingle(),
    supabase.from("stores").select("id,name,slug,business_name,description,selected_plan_id,lifecycle_status,is_published,onboarding_completed_at,created_at").eq("owner_id", user.id).maybeSingle(),
  ]);
  if (!store) redirect("/onboarding/");
  const status = statusCopy[store.lifecycle_status] ?? statusCopy.setup_incomplete;
  return <>
    <section className="hero dashboard-hero"><div className="wrap"><div className="dashboard-top"><div><span className="eyebrow"><IconZap /> Seller dashboard</span><h1 className="h-lg" style={{ marginTop: 16 }}>Good to see you{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}.</h1><p className="lead">Your store is yours to build. Keep this page as your control centre.</p></div><LogoutButton /></div></div></section>
    <section className="section"><div className="wrap">
      <div className="dashboard-grid">
        <article className="card dashboard-card dashboard-store"><div className="dashboard-card-head"><span className="feat-icon"><IconStore /></span><span className={`status status-${store.lifecycle_status}`}>{status.label}</span></div><h2 className="h-md">{store.name}</h2><p className="store-url">beevo.in/store/{store.slug}</p><p>{status.detail}</p><div className="dashboard-actions"><Link className="btn btn-dark" href={`/store/${store.slug}/`}>View store <IconArrowRight /></Link><Link className="btn btn-ghost" href="/dashboard/subscription/">Subscription</Link><Link className="btn btn-ghost" href="/dashboard/account/">Account settings</Link></div></article>
        <article className="card dashboard-card"><span className="feat-icon"><IconPackage /></span><h2 className="h-md">Catalogue and orders</h2><p>Manage products, categories, variants, private media, inventory and customer order requests from one seller workspace.</p><div className="dashboard-actions"><Link className="btn btn-dark" href="/dashboard/products/">Manage products <IconArrowRight /></Link><Link className="btn btn-ghost" href="/dashboard/orders/">Orders</Link><Link className="btn btn-ghost" href="/dashboard/analytics/">Analytics</Link></div><span className="dashboard-note"><IconShield /> Orders are created as requests; stock changes only when you confirm one.</span></article>
      </div>
      <div className="dashboard-lower"><article className="card dashboard-card"><h2 className="h-md">Account snapshot</h2><dl className="account-list"><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>WhatsApp</dt><dd>{profile?.whatsapp_number ?? "Not added"}</dd></div><div><dt>Plan selected</dt><dd>{store.selected_plan_id ?? "Not selected"}</dd></div></dl><Link className="read-more" href="/dashboard/account/">Edit account <IconArrowRight /></Link></article><article className="card dashboard-card"><h2 className="h-md">What happens next</h2><ul className="check"><li>Review your store details and catalogue.</li><li>A separate verified subscription flow will be required before publishing.</li><li>Customer requests are saved as snapshots and handed to WhatsApp when you are ready.</li></ul></article></div>
    </div></section>
  </>;
}
