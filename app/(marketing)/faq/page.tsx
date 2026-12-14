import type { Metadata } from "next";
import { Faq, CtaPanel } from "@/components/Sections";
export const metadata: Metadata = { title: { absolute: "FAQ" }, description: "Find answers about pricing, customer payments, WhatsApp orders, digital products, themes and subscription renewal.", keywords: ["BEEVO FAQ", "WhatsApp store questions", "online store payments", "subscription renewal"] };
export default function Page() { return (<><section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow">FAQ</span><h1 className="h-xl" style={{ marginTop: 20 }}>Questions, <span className="lime">answered honestly.</span></h1></div></section><Faq /><CtaPanel /></>); }
