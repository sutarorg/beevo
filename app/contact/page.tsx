import type { Metadata } from "next";
import { SITE } from "@/lib/site";
export const metadata: Metadata = { title: "Contact", description: "Contact BEEVO for support and business enquiries." };
export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow">Contact</span><h1 className="h-xl" style={{ marginTop: 20 }}>Need support?<br /><span className="lime">Talk to us.</span></h1><p className="lead" style={{ marginTop: 16 }}>Email us at <a href={`mailto:${SITE.supportEmail}`} style={{ color: "var(--lime)" }}>{SITE.supportEmail}</a> or use the form below.</p></div></section>
    <section className="section"><div className="wrap">
      <form className="form" action="/contact/" method="get" aria-label="Contact form">
        <label>Your name<input name="name" required autoComplete="name" /></label>
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Subject<input name="subject" /></label>
        <label>Message<textarea name="message" rows={5} required /></label>
        <p className="note">Phase 1: this form validates in the browser. Email sending (Resend) is wired in Phase 5; submissions will be stored in <code>contact_submissions</code> then. Recipient: {SITE.supportEmail}.</p>
        <button className="btn btn-dark" type="submit">Send message</button>
      </form>
    </div></section>
  </>);
}
