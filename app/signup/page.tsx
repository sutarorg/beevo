import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "Create your store", description: "Create a BEEVO account and your storefront." };
export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow">Create your store</span><h1 className="h-xl" style={{ marginTop: 16 }}>Start your BEEVO store</h1><p className="lead">Account creation and store setup are implemented in Phase 2 (Supabase Auth + store provisioning). This page is the real entry point — every CTA on the site lands here.</p></div></section>
    <section className="section"><div className="wrap">
      <form className="form" action="/signup/" method="get" aria-label="Create account">
        <label>Full name<input name="name" required autoComplete="name" /></label>
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>WhatsApp number<input name="whatsapp" inputMode="tel" required placeholder="10-digit Indian mobile number" /></label>
        <label>Store name<input name="store" required placeholder="e.g. Sharma Boutique" /></label>
        <p className="note">Phase 1: form validates in the browser only. No account is created and no data is sent. Phase 2 connects this to Supabase Auth, creates your profile and your one store, then takes you to plan selection (₹299 / ₹799 / ₹2,499 via Razorpay).</p>
        <button className="btn btn-lime" type="submit">Continue to store setup</button>
        <p>Already have an account? <Link href="/login/" style={{ color: "var(--green-800)", fontWeight: 700 }}>Login</Link></p>
      </form>
    </div></section>
  </>);
}
