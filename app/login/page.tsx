import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "Login", description: "Login to your BEEVO seller dashboard." };
export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow">Login</span><h1 className="h-xl" style={{ marginTop: 16 }}>Welcome back</h1><p className="lead">Seller login is implemented in Phase 2 (Supabase Auth). This page is the real login entry point.</p></div></section>
    <section className="section"><div className="wrap">
      <form className="form" action="/login/" method="get" aria-label="Login">
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
        <p className="note">Phase 1: form validates in the browser only. No credentials are sent or stored.</p>
        <button className="btn btn-dark" type="submit">Login</button>
        <p>No account yet? <Link href="/signup/" style={{ color: "var(--green-800)", fontWeight: 700 }}>Create your store</Link></p>
      </form>
    </div></section>
  </>);
}
