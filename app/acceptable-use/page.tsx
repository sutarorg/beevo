import type { Metadata } from "next";
export const metadata: Metadata = { title: "Acceptable Use Policy", description: "What BEEVO stores must not be used for." };
export default function Page() {
  return (<><section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow">Legal</span><h1 className="h-xl" style={{ marginTop: 16 }}>Acceptable Use Policy</h1><p className="lead">What BEEVO stores must not be used for.</p></div></section>
  <section className="section"><div className="wrap prose">
    <h2 className="h-md">Prohibited content</h2><p>No illegal goods or services, no counterfeit products, no misleading claims, and no content that infringes others&apos; rights.</p>
    <h2 className="h-md">Prohibited behaviour</h2><p>No spam, no scraping, no attempts to access other sellers&apos; data, and no misuse of the WhatsApp handoff to send unsolicited messages.</p>
    <h2 className="h-md">Enforcement</h2><p>We may suspend or terminate stores that violate this policy, with notice where reasonably possible.</p>
    <p style={{ color: "var(--muted)", fontSize: 13 }}><em>Phase 1 draft — to be reviewed by an authorised person before production publication.</em></p>
  </div></section></>);
}
