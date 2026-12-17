import type { Metadata } from "next";
import { IconZap } from "@/components/Icons";
export const metadata: Metadata = { title: { absolute: "Privacy Policy" }, description: "Understand how BEEVO collects, uses and protects information from sellers and their customers.", keywords: ["BEEVO privacy policy", "data protection", "seller data", "customer data"] };
export default function Page() {
  return (<><section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow"><IconZap /> Legal</span><h1 className="h-xl" style={{ marginTop: 16 }}>Privacy Policy</h1><p className="lead">How BEEVO collects, uses and protects personal data. Effective 2026.</p></div></section>
  <section className="section"><div className="wrap prose">
    <h2 className="h-md">What we collect</h2><p>Account details (name, email, phone, WhatsApp number), store and product data you enter, order records, subscription payment references from Razorpay, and basic analytics events. We do not store card or UPI credentials — payments are processed by Razorpay.</p>
    <h2 className="h-md">How we use it</h2><p>To operate your storefront, process orders, manage your subscription, send transactional email via Resend, and improve the product. We do not sell personal data.</p>
    <h2 className="h-md">WhatsApp handoff</h2><p>When a customer orders, BEEVO opens WhatsApp with a pre-filled summary. The customer sends it themselves. BEEVO does not read your WhatsApp conversations and does not claim that opening WhatsApp means a message was delivered or read.</p>
    <h2 className="h-md">Customer data in your store</h2><p>When you collect customer names, phone numbers and addresses through your store, you are the data controller for that information. Use it only to fulfil orders and communicate about them. BEEVO processes it on your behalf to operate your store.</p>
    <h2 className="h-md">Cookies and analytics</h2><p>We use only essential cookies for authentication and basic, privacy-respecting analytics events (store visits, order activity). We do not use advertising trackers on authenticated account pages.</p>
    <h2 className="h-md">Data retention and deletion</h2><p>We keep account and order data while your account is active. You can request access, correction or deletion of your data by emailing tejassutar.business@gmail.com. Order and payment records may be retained where required for tax or legal compliance.</p>
    <h2 className="h-md">Security</h2><p>Data is stored in Supabase PostgreSQL with row-level security isolating each store&apos;s data. Service-role credentials, Razorpay secrets and email keys are server-only and never shipped to browsers.</p>
    <h2 className="h-md">Contact</h2><p>Privacy enquiries: tejassutar.business@gmail.com</p>
  </div></section></>);
}
