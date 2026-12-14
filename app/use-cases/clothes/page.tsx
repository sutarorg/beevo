import type { Metadata } from "next";
import UseCase from "@/components/UseCase";
export const metadata: Metadata = { title: { absolute: "Sell Clothes Online With WhatsApp Orders" }, description: "Showcase your clothing in your own store with size and colour variants and receive orders directly on WhatsApp.", keywords: ["sell clothes online India", "clothing store website", "boutique online store", "size and colour variants"] };
export default function Page() {
  return <UseCase eyebrow="Sell clothes online" h1={<>Sizes, colours, variants — <span className="lime">handled.</span></>} lead="List kurtas, dresses and more with size and colour variants, each with its own price and stock." img="/images/clothes.jpg" alt="Clothing rack in a boutique"
    painsTitle="The problem with clothing DMs" pains={["The same kurta in M and L is two different things to a customer — but DMs treat it as one.", "'Is this available in my size?' is the most repeated question in clothing selling.", "Wrong-variant packing happens when orders are paragraphs of text."]}
    stepsTitle="How it works for clothing sellers" steps={[{ t: "Add products with options", d: "Define Size and Colour options for each garment." }, { t: "Create variants", d: "Each size-colour combination gets its own price and stock level." }, { t: "Share product links", d: "Link posts and bio to the store; customers pick their exact variant." }, { t: "Order arrives structured", d: "The WhatsApp summary names the exact variant — pack with confidence." }]}
    checksTitle="What you get" checks={["Size and colour variants", "Per-variant price and stock", "Category browsing (kurtas, dresses…)", "WhatsApp order summary with variant details"]}
    faq={[{ q: "Can different sizes have different prices?", a: "Yes. Each variant carries its own price and stock, so XL can cost more than S if you want." }, { q: "How do size charts and returns work?", a: "You handle them in the WhatsApp conversation, as you do today. BEEVO structures the order; you manage the relationship." }]}
    limits="Size charts and returns are handled by you in the WhatsApp conversation, as today. BEEVO does not process customer payments in V1." />;
}
