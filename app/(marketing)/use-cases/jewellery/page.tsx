import type { Metadata } from "next";
import UseCase from "@/components/UseCase";
export const metadata: Metadata = { title: { absolute: "Sell Jewellery Online With Your Own Store" }, description: "Display your jewellery collection in a clean online catalogue and let customers send their orders to you on WhatsApp.", keywords: ["sell jewellery online India", "jewellery catalogue website", "imitation jewellery store", "WhatsApp jewellery orders"] };
export default function Page() {
  return <UseCase eyebrow="Sell jewellery online" h1={<>Show every detail. <span className="lime">Take the order on WhatsApp.</span></>} lead="Present pieces with clear photos and descriptions, then confirm the order in conversation where trust is built." img="/images/jewellery.jpg" alt="Gold and pearl jewellery on green velvet"
    painsTitle="The problem with jewellery selling" pains={["Customers need close-up detail before they trust a piece — photos in DMs are hard to browse.", "Re-sending photos one by one to every enquiry does not scale.", "Confusion about which exact piece was ordered causes disputes."]}
    stepsTitle="How it works for jewellery sellers" steps={[{ t: "List each piece properly", d: "Clear photos, materials, and price on its own product page." }, { t: "Use variants for sets", d: "Necklace-only vs full set, plated vs solid — each variant priced separately." }, { t: "Share the store link", d: "Customers browse the full collection before messaging." }, { t: "Confirm the exact piece", d: "The order summary names the piece and variant, so there is no ambiguity." }]}
    checksTitle="What you get" checks={["Clear product pages with photos", "Variants for designs and sets", "Order summary with exact item details", "Conversation stays on WhatsApp"]}
    faq={[{ q: "Does BEEVO verify materials or authenticity?", a: "No. You confirm authenticity, materials and payment directly with the customer in conversation — BEEVO structures the order, it does not certify products." }]}
    limits="BEEVO does not verify materials or process payments — you confirm authenticity and payment directly with the customer." />;
}
