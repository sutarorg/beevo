import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { IconPhone, IconZap } from "@/components/Icons";
import ContactForm from "@/components/ContactForm";
export const metadata: Metadata = { title: { absolute: "Contact" }, description: "Get in touch with the BEEVO team for help with your store, account, subscription or payment questions.", keywords: ["contact BEEVO", "BEEVO support", "online store help"] };
export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow"><IconZap /> Contact</span><h1 className="h-xl" style={{ marginTop: 20 }}>Need support?<br /><span className="lime">Talk to us.</span></h1><p className="lead" style={{ marginTop: 14 }}>Email us at <a href={`mailto:${SITE.supportEmail}`} style={{ color: "var(--lime)" }}>{SITE.supportEmail}</a> or use the form below.</p></div></section>
    <section className="section"><div className="wrap split">
      <div>
        <h2 className="h-md">Before you write</h2>
        <ul className="check">
          <li>Subscription questions: include your account email and Razorpay payment ID.</li>
          <li>Store questions: include your store URL (beevo.in/your-store).</li>
          <li>Privacy requests: email us from your account email.</li>
        </ul>
        <div className="card" style={{ padding: 22, marginTop: 24 }}>
          <h3 style={{ display: "flex", gap: 8, alignItems: "center" }}><IconPhone width={18} height={18} /> Email</h3>
          <p style={{ margin: 0 }}><a href={`mailto:${SITE.supportEmail}`} style={{ color: "var(--green-800)", fontWeight: 700 }}>{SITE.supportEmail}</a></p>
          <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 8 }}>We read every message. Include your store URL or account email so we can help faster.</p>
        </div>
      </div>
      <ContactForm recipient={SITE.supportEmail} />
    </div></section>
  </>);
}
