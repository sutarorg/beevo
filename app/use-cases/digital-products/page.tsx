import type { Metadata } from "next";
import UseCase from "@/components/UseCase";
export const metadata: Metadata = { title: { absolute: "Sell Digital Products Through WhatsApp Orders" }, description: "List your digital products, take orders on WhatsApp and share delivery details after you confirm each order.", keywords: ["sell digital products India", "digital product store", "sell files online", "WhatsApp orders"] };
export default function Page() {
  return <UseCase eyebrow="Sell digital products online" h1={<>Digital products, <span className="lime">delivered in conversation.</span></>} lead="List ebooks, templates, courses and more; after the order is confirmed on WhatsApp, share delivery details there." img="/images/digital.jpg" alt="Creator desk with laptop and phone"
    painsTitle="The problem with digital product selling" pains={["Buyers want to see what is inside before they pay — DMs make that hard.", "Delivery links get lost in long chat histories.", "Tracking who bought what (and what version) is manual work."]}
    stepsTitle="How it works for digital products" steps={[{ t: "List the product properly", d: "Photos/previews, description, and price on its own page." }, { t: "Attach digital assets", d: "Keep files and delivery links organised per product in your dashboard." }, { t: "Customer orders on WhatsApp", d: "Structured order summary arrives in your chat." }, { t: "Deliver in the same conversation", d: "Confirm payment, then share the file or link where the customer already is." }]}
    checksTitle="What you get" checks={["Digital product listings", "File/link delivery via WhatsApp", "Order records per product", "No customer app download"]}
    faq={[{ q: "Does BEEVO deliver files automatically?", a: "No. In V1 you confirm payment and send the product yourself in the WhatsApp conversation. BEEVO keeps the order record organised." }]}
    limits="BEEVO does not process customer payments or automate delivery in V1 — you confirm payment and send the product yourself." />;
}
