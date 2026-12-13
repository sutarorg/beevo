import type { Metadata } from "next";
export const metadata: Metadata = { title: "Privacy Policy", description: "How BEEVO collects, uses and protects personal data." };
export default function Page() {
  return (<><section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow">Legal</span><h1 className="h-xl" style={{ marginTop: 16 }}>Privacy Policy</h1><p className="lead">How BEEVO collects, uses and protects personal data.</p></div></section>
  <section className="section"><div className="wrap prose">
    <h2 className="h-md">What we collect</h2><p>Account details (name, email, phone, WhatsApp number), store and product data you enter, order records, subscription payment references from Razorpay, and basic analytics events. We do not store card or UPI credentials — payments are processed by Razorpay.</p>
    <h2 className="h-md">How we use it</h2><p>To operate your storefront, process orders, manage your subscription, send transactional email via Resend, and improve the product. We do not sell personal data.</p>
    <h2 className="h-md">WhatsApp handoff</h2><p>When a customer orders, BEEVO opens WhatsApp with a pre-filled summary. The customer sends it themselves. BEEVO does not read your WhatsApp conversations.</p>
    <h2 className="h-md">Your rights</h2><p>You can request access, correction or deletion of your data by emailing tejassutar.business@gmail.com. Order records may be retained where required for tax or legal compliance.</p>
    <h2 className="h-md">Contact</h2><p>Privacy enquiries: tejassutar.business@gmail.com</p>
    <p style={{ color: "var(--muted)", fontSize: 13 }}><em>Phase 1 draft — to be reviewed by an authorised person before production publication.</em></p>
  </div></section></>);
}
