import type { Metadata } from "next";
import Landing from "@/components/Landing";
export const metadata: Metadata = { title: "For Small Business", description: "A simple online store for local shops and small businesses in India." };
export default function Page() {
  return <Landing eyebrow="For small business" h1={<>Your shop, <span className="lime">now online.</span></>} lead="List what you sell, share the link with regulars, and take orders on WhatsApp — no new app for customers to learn." img="/images/hero-seller.jpg" alt="Small business owner in her boutique" paras={["Small businesses in India already sell through WhatsApp and word of mouth. BEEVO adds a browsable catalogue so customers can see what's available before they message.", "Set up once, update products when stock changes, and keep every order in one list instead of scattered chats."]} checks={["Simple setup, one store", "Catalogue your regulars can browse", "Orders on your existing WhatsApp", "Works for shops, home businesses and services"]} limits="BEEVO does not handle delivery or customer payments in V1 — you keep your current process." />;
}
