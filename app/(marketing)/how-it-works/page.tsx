import type { Metadata } from "next";
import Link from "next/link";
import { Pricing, Faq, CtaPanel } from "@/components/Sections";
import { IconStore, IconPackage, IconLink, IconMessage, IconArrowRight, IconZap, IconCheck } from "@/components/Icons";

export const metadata: Metadata = { title: { absolute: "How It Works" }, description: "Create your store, add products, share your link and start receiving clear order summaries on WhatsApp.", keywords: ["how to sell on WhatsApp", "WhatsApp ordering system", "create online store", "store link"] };

const STEPS = [
  { icon: IconStore, t: "Create your store", d: "Sign up with your email and WhatsApp number, name your store, and choose your URL. BEEVO provisions your profile, your one store, and your storefront settings automatically. There is exactly one default storefront theme — nothing to choose, nothing to maintain.", points: ["Email + WhatsApp number signup", "Automatic store provisioning", "One default theme"] },
  { icon: IconPackage, t: "Add your products", d: "Create categories, then add products with photos, descriptions and prices. Define options (Size, Colour) and variants for each combination, each with its own price and stock. Publish when your catalogue looks right.", points: ["Categories and products", "Options and variants", "Per-variant price and stock"] },
  { icon: IconLink, t: "Share your store link", d: "Your store lives at beevo.in/your-store. Put it in your Instagram bio, WhatsApp Status, Google Business profile, and on packaging. Link individual posts to product pages so followers land on the exact item.", points: ["One link for every channel", "Product-level links for posts", "Works in any mobile browser"] },
  { icon: IconMessage, t: "Receive orders on WhatsApp", d: "The customer enters name and address, reviews the order, and taps 'Create order request'. After the request is saved, they choose 'Open WhatsApp'. WhatsApp opens with the summary pre-filled in the chat with your number. The customer reviews it and presses send — BEEVO does not claim that opening WhatsApp means a message was delivered or read. The order is saved to your order list.", points: ["Pre-filled order summary", "Customer presses send", "Order saved to your list"] },
];

export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow"><IconZap /> How it works</span><h1 className="h-xl" style={{ marginTop: 20 }}>Four steps.<br /><span className="lime">One WhatsApp order.</span></h1><p className="lead" style={{ marginTop: 14, maxWidth: 600 }}>The customer browses your store on the web, chooses options, and confirms on WhatsApp with a pre-filled order summary. You confirm back in the same conversation.</p></div></section>
    <section className="section"><div className="wrap">
      {STEPS.map((s, i) => (
        <div className="split" key={s.t} style={{ padding: "26px 0", borderBottom: "1px solid var(--line)" }}>
          <div>
            <div className="step-num">Step {String(i + 1).padStart(2, "0")}</div>
            <div className="feat-icon" style={{ marginTop: 10 }}><s.icon /></div>
            <h2 className="h-md">{s.t}</h2>
            <p className="lead">{s.d}</p>
          </div>
          <div className="card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: 14, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--muted)" }}>At a glance</h3>
            <ul className="check">{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        </div>
      ))}
      <div className="card" style={{ padding: 28, marginTop: 36, background: "var(--lime-soft)", borderColor: "#D8EFC0" }}>
        <h2 className="h-md" style={{ display: "flex", gap: 10, alignItems: "center" }}><IconCheck /> What happens after the order</h2>
        <p style={{ color: "#33443C" }}>You confirm availability, payment and delivery in the WhatsApp conversation — exactly as you would today. BEEVO keeps the record organised: order status, items, and event history in one list. Payment is arranged directly between you and your customer; BEEVO does not process payments for seller orders in V1.</p>
        <Link className="btn btn-dark" href="/signup/">Create your store <IconArrowRight /></Link>
      </div>
    </div></section>
    <Pricing /><Faq /><CtaPanel />
  </>);
}
