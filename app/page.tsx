import type { Metadata } from "next";
import { Hero, Intro, Steps, FeatureCards, Stories, Testimonials, Articles, CtaPanel } from "@/components/Sections";

export const metadata: Metadata = { title: { absolute: "Create Your Online Store and Get WhatsApp Orders" }, description: "Build your own online store, share one link and receive orders on WhatsApp with no commission on your orders.", keywords: ["online store builder India", "WhatsApp store", "sell on WhatsApp", "WhatsApp order website", "BEEVO"] };

export default function Home() {
  return (<><Hero /><Intro /><Steps /><FeatureCards /><Stories /><Testimonials /><Articles /><CtaPanel /></>);
}
