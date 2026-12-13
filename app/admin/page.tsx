import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getAdminContext } from "@/lib/server/admin";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import AdminWorkspace from "@/components/AdminWorkspace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin operations", robots: { index: false, follow: false } };

export default async function AdminPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const result = await getAdminContext();
  if (result.error === "unauthenticated") redirect("/login/?next=/admin/");
  if (result.error) return <section className="section auth-section"><div className="wrap"><div className="auth-config-notice card"><h1 className="h-md">Super-admin access required.</h1><p className="lead">This route is protected by Supabase Auth and the database-backed admin registry. A frontend role or hidden URL is never enough.</p><Link className="btn btn-dark" href="/dashboard/">Back to dashboard</Link></div></div></section>;
  return <section className="section dashboard-section"><div className="wrap"><AdminWorkspace /></div></section>;
}
