import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { adminErrorResponse, getAdminContext } from "@/lib/server/admin";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import AuthConfigNotice from "@/components/AuthConfigNotice";
import AdminWorkspace from "@/components/AdminWorkspace";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin operations", robots: { index: false, follow: false } };

export default async function AdminPage() {
  if (!hasSupabasePublicConfig()) return <AuthConfigNotice />;
  const result = await getAdminContext();
  if (result.error === "unauthenticated") redirect("/admin/login/?next=/admin/");
  if (result.error) {
    const access = adminErrorResponse(result.error);
    const title = result.error === "unverified" ? "Verify your email first." : result.error === "unregistered" ? "Administrator registration is missing." : result.error === "disabled" ? "Administrator access is disabled." : result.error === "configuration" ? "Admin configuration is unavailable." : result.error === "unavailable" ? "Admin registry is temporarily unavailable." : "Super-admin access required.";
    const detail = result.error === "unregistered"
      ? "Your verified Auth account is valid, but it is not present in the database-backed admin_users registry. An operator must provision it; the browser cannot grant this role."
      : result.error === "disabled"
        ? "The server found your admin registry row, but it is disabled. No client-side role or hidden URL can override that state."
        : result.error === "unverified"
          ? "The admin boundary requires Supabase Auth email verification before it checks the administrator registry."
          : access.message;
    return <section className="section auth-section"><div className="wrap"><div className="auth-config-notice card"><span className={`status status-${result.error}`}>{result.error}</span><h1 className="h-md">{title}</h1><p className="lead">{detail}</p><p className="note">This route preserves server-side Auth, verified email, the admin_users registry and service-role boundaries.</p><Link className="btn btn-dark" href="/dashboard/">Back to dashboard</Link></div></div></section>;
  }
  return <section className="section dashboard-section"><div className="wrap"><AdminWorkspace /></div></section>;
}
