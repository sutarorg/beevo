import type { Metadata } from "next";
import Link from "next/link";
import { Steps, Pricing, Faq, CtaPanel } from "@/components/Sections";
export const metadata: Metadata = { title: "How it works", description: "How BEEVO works: create your store, add products, share the link, receive orders on WhatsApp." };
export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow">How it works</span><h1 className="h-xl" style={{ marginTop: 20 }}>Four steps.<br /><span className="lime">One WhatsApp order.</span></h1><p className="lead" style={{ marginTop: 16, maxWidth: 560 }}>The customer browses your store on the web, chooses options, and confirms on WhatsApp with a pre-filled order summary. You confirm back in the same conversation.</p></div></section>
    <Steps />
    <section className="section"><div className="wrap prose"><h2 className="h-md">What happens at checkout</h2><p>The customer enters name and address, reviews the order, and taps &quot;Order on WhatsApp&quot;. WhatsApp opens with the summary pre-filled in the chat with your number. The customer presses send — BEEVO does not claim that opening WhatsApp means a message was delivered or read. The order is also saved to your order list.</p><h2 className="h-md">What happens next</h2><p>You confirm availability, payment and delivery in the conversation, exactly as you would today. BEEVO keeps the record organised.</p><p><Link className="btn btn-dark" href="/signup/">Create your store</Link></p></div></section>
    <Pricing /><Faq /><CtaPanel />
  </>);
}
