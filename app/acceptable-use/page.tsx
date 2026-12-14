import type { Metadata } from "next";
import { IconZap } from "@/components/Icons";
export const metadata: Metadata = { title: { absolute: "Acceptable Use" }, description: "See what sellers may and may not list or do while running a store on BEEVO.", keywords: ["BEEVO acceptable use", "prohibited products", "seller rules"] };
export default function Page() {
  return (<><section className="hero"><div className="wrap" style={{ padding: "56px 0" }}><span className="eyebrow"><IconZap /> Legal</span><h1 className="h-xl" style={{ marginTop: 16 }}>Acceptable Use Policy</h1><p className="lead">What BEEVO stores must not be used for. Effective 2026.</p></div></section>
  <section className="section"><div className="wrap prose">
    <h2 className="h-md">Prohibited content</h2><p>No illegal goods or services, no counterfeit products, no misleading claims about products or pricing, and no content that infringes others&apos; intellectual property or privacy rights.</p>
    <h2 className="h-md">Prohibited behaviour</h2><p>No spam, no scraping, no attempts to access other sellers&apos; data, no automated abuse of the platform, and no misuse of the WhatsApp handoff to send unsolicited messages. Customer contact details collected through your store must be used only for order fulfilment and related communication.</p>
    <h2 className="h-md">Accuracy</h2><p>Product photos, prices, stock levels and delivery claims must be accurate. Listing items you cannot supply, or using bait pricing, is prohibited.</p>
    <h2 className="h-md">Enforcement</h2><p>We may suspend or terminate stores that violate this policy, with notice where reasonably possible. Repeated or serious violations may result in immediate termination without refund.</p>
    <h2 className="h-md">Reporting</h2><p>To report a store or content, email tejassutar.business@gmail.com with the store URL and a description of the issue.</p>
  </div></section></>);
}
