import type { Metadata } from "next";
import UseCase from "@/components/UseCase";
export const metadata: Metadata = { title: "For Small Business", description: "A simple online store for local shops and small businesses in India — orders on WhatsApp." };
export default function Page() {
  return <UseCase eyebrow="For small business" h1={<>Your shop, <span className="lime">now online.</span></>} lead="List what you sell, share the link with regulars, and take orders on WhatsApp — no new app for customers to learn." img="/images/hero-seller.jpg" alt="Small business owner in her boutique"
    painsTitle="The problem this solves" pains={["Regulars ask 'what's available today?' because there is no browsable catalogue.", "Orders arrive as long WhatsApp paragraphs — easy to misread, hard to pack from.", "New customers find you by word of mouth but have nowhere to browse before messaging."]}
    stepsTitle="How it works for small businesses" steps={[{ t: "Create your store", d: "Sign up, name your store, and add the WhatsApp number orders should reach." }, { t: "Add your catalogue", d: "List products with photos and prices, organised into categories your customers understand." }, { t: "Share the link", d: "Send it to regulars, put it on packaging, and add it to your Google Business profile." }, { t: "Take orders on WhatsApp", d: "Structured order summaries arrive in your existing WhatsApp. Confirm and deliver as usual." }]}
    checksTitle="What you get" checks={["Simple setup — one store, one theme", "A catalogue your regulars can browse", "Orders on your existing WhatsApp number", "Works for shops, home businesses and services"]}
    faq={[{ q: "Do my customers need to learn a new app?", a: "No. They browse in their phone browser and confirm on WhatsApp — the app they already use." }, { q: "What if I stop renewing?", a: "Your storefront stops accepting new orders until you renew, but your products and order history are kept so you can resume." }]}
    limits="BEEVO does not handle delivery or customer payments in V1 — you keep your current process for both." />;
}
