import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import { IconArrowRight, IconCheck, IconPackage, IconShield, IconStore, IconZap } from "@/components/Icons";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard", description: "Manage your BEEVO store.", robots: { index: false, follow: false } };

const statusCopy: Record<string, { label: string; detail: string }> = {
  setup_incomplete: { label: "Setup incomplete", detail: "Finish onboarding before sharing your store." },
  unpublished: { label: "Unpublished", detail: "Your store is saved but is not public yet." },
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
  const firstName = profile?.full_name?.split(" ")[0];
  const readiness = [
    { done: Boolean(store.onboarding_completed_at), label: "Store setup completed", detail: store.onboarding_completed_at ? "Your onboarding record is complete." : "Continue onboarding to finish your store details." },
    { done: Boolean(store.selected_plan_id), label: "Plan intent recorded", detail: store.selected_plan_id ? `${store.selected_plan_id} plan selected during setup.` : "Choose a plan in onboarding before finishing setup." },
    { done: Boolean(store.is_published), label: "Store visibility", detail: store.is_published ? "Customers can view the published storefront." : "Your storefront is not public yet." },
  ];

  return <section className="dashboard-section dashboard-overview-page"><div className="wrap dashboard-overview">
    <div className="overview-intro">
      <div><span className="eyebrow"><IconZap /> Overview</span><h1 className="h-lg" style={{ marginTop: 16 }}>Good to see you{firstName ? `, ${firstName}` : ""}.</h1><p className="lead">A clear view of your saved store state, catalogue and next actions.</p></div>
      <div className="overview-intro-actions"><Link className="btn btn-lime" href={`/store/${store.slug}/`}>View store <IconArrowRight /></Link><Link className="btn btn-ghost" href="/dashboard/account/">Edit account</Link></div>
    </div>

    <article className="card overview-store-card">
      <div className="overview-store-main"><div className="overview-icon"><IconStore /></div><div><div className="overview-card-label">Store snapshot</div><h2 className="h-md">{store.name}</h2><p className="store-url">beevo.in/store/{store.slug}</p><p className="overview-muted">{status.detail}</p></div></div>
      <span className={`status status-${store.lifecycle_status}`}>{status.label}</span>
      <div className="overview-store-actions"><Link className="btn btn-dark" href="/dashboard/products/"><IconPackage /> Manage products</Link><Link className="btn btn-ghost" href="/dashboard/orders/">View orders</Link><Link className="btn btn-ghost" href="/dashboard/subscription/">Subscription</Link></div>
    </article>

    <div className="overview-grid">
      <article className="card overview-panel"><div className="overview-panel-heading"><div><span className="overview-card-label">Saved state</span><h2 className="h-md">Store readiness</h2></div><IconShield /></div><ul className="overview-checklist">{readiness.map((item) => <li key={item.label} className={item.done ? "complete" : ""}><span className="overview-check-icon">{item.done ? <IconCheck /> : <span />}</span><span><strong>{item.label}</strong><small>{item.detail}</small></span></li>)}</ul></article>
      <article className="card overview-panel"><div className="overview-panel-heading"><div><span className="overview-card-label">Account snapshot</span><h2 className="h-md">Your details</h2></div><IconStore /></div><dl className="account-list"><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>WhatsApp</dt><dd>{profile?.whatsapp_number ?? "Not added"}</dd></div><div><dt>Plan selected</dt><dd>{store.selected_plan_id ?? "Not selected"}</dd></div></dl><Link className="read-more" href="/dashboard/account/">Manage account <IconArrowRight /></Link></article>
    </div>

    <div className="overview-truth"><IconShield /><p><strong>Only saved workspace data is shown here.</strong> Revenue, customer payment metrics, orders and analytics are available in their own sections when persisted data exists.</p><Link className="read-more" href="/dashboard/analytics/">Open analytics <IconArrowRight /></Link></div>
  </div></section>;
}
