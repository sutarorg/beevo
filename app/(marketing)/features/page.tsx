import type { Metadata } from "next";
import Link from "next/link";
import { Pricing, Faq, CtaPanel } from "@/components/Sections";
import { IconStore, IconPackage, IconPalette, IconMessage, IconReceipt, IconChart, IconArrowRight, IconShield, IconZap } from "@/components/Icons";

export const metadata: Metadata = { title: { absolute: "Features" }, description: "Manage products, variants, WhatsApp checkout, orders and store analytics from one simple storefront built for Indian sellers.", keywords: ["online store features", "WhatsApp checkout", "product variants", "order management", "store analytics"] };

const FEATURES = [
  { icon: IconStore, t: "Store creation", d: "Your own storefront at beevo.in/your-store with your business name, logo and WhatsApp number. One store per seller account in V1 — no marketplace, no shared listing.", inc: ["Unique store URL", "Business name, logo and contact details", "Publish / unpublish control"] },
  { icon: IconPackage, t: "Product catalogue", d: "Organise products into categories with photos, descriptions and prices. Customers browse on any phone browser — no app download.", inc: ["Categories and product pages", "Photos, descriptions and prices", "Active / inactive product control"] },
  { icon: IconPalette, t: "Options & variants", d: "Define options like Size and Colour, then variants for each combination. Every variant carries its own price and stock level.", inc: ["Options and option values", "Per-variant price and stock", "SKU support"] },
  { icon: IconMessage, t: "WhatsApp order handoff", d: "Checkout builds a readable order summary and opens WhatsApp with it pre-filled. The customer reviews it and presses send. BEEVO never claims that opening WhatsApp means a message was delivered or read.", inc: ["Pre-filled order summary", "Customer name and address capture", "Order saved to your order list"] },
  { icon: IconReceipt, t: "Order management", d: "Every order in one list with status tracking — new, confirmed, fulfilled, cancelled — instead of hunting through chat history.", inc: ["Order list with statuses", "Order items with variant details", "Order event history"] },
  { icon: IconChart, t: "Store analytics", d: "Track store visits and order activity so you know which products and categories are working.", inc: ["Store visit events", "Order activity tracking", "Per-store analytics"] },
];

export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow"><IconZap /> Features</span><h1 className="h-xl" style={{ marginTop: 20 }}>Everything you need to sell.<br /><span className="lime">Nothing you don&apos;t.</span></h1><p className="lead" style={{ marginTop: 14, maxWidth: 600 }}>Every feature below is part of the BEEVO product plan. If a capability is not listed, BEEVO does not claim it.</p><div className="hero-ctas"><Link className="btn btn-lime" href="/signup/">Create your store <IconArrowRight /></Link></div></div></section>
    <section className="section"><div className="wrap">
      {FEATURES.map((f, i) => (
        <div className="split" key={f.t} style={{ padding: "28px 0", borderBottom: "1px solid var(--line)" }}>
          <div>
            <div className="feat-icon"><f.icon /></div>
            <h2 className="h-md" style={{ marginTop: 4 }}>{f.t}</h2>
            <p className="lead">{f.d}</p>
          </div>
          <div className="card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: 14, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--muted)" }}>What&apos;s included</h3>
            <ul className="check">{f.inc.map((x) => <li key={x}>{x}</li>)}</ul>
            <p style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 12 }}>Feature {String(i + 1).padStart(2, "0")} of 06 · Included in every paid plan</p>
          </div>
        </div>
      ))}
      <div className="card" style={{ padding: 28, marginTop: 36, background: "var(--lime-soft)", borderColor: "#D8EFC0" }}>
        <h2 className="h-md" style={{ display: "flex", gap: 10, alignItems: "center" }}><IconShield /> What BEEVO deliberately does not do in V1</h2>
        <ul className="check">
          <li>No customer payments for seller orders — you arrange payment directly.</li>
          <li>No theme gallery — exactly one default storefront theme.</li>
          <li>No automatic WhatsApp sending — the customer presses send.</li>
          <li>No marketplace — your store is independent, not a listing.</li>
        </ul>
      </div>
    </div></section>
    <Pricing /><Faq /><CtaPanel />
  </>);
}
