import Link from "next/link";
import { IconShield, IconArrowRight } from "@/components/Icons";

export default function AuthConfigNotice() {
  return <section className="section auth-section"><div className="wrap"><div className="auth-config-notice card"><span className="feat-icon"><IconShield /></span><h1 className="h-md">Authentication needs configuration.</h1><p className="lead">Set the Supabase public URL and publishable key in <code>.env.local</code>, apply the Phase 2 migration, and reload this page. No account data is simulated or stored without Supabase.</p><Link className="btn btn-dark" href="/login/">Back to login <IconArrowRight /></Link></div></div></section>;
}
