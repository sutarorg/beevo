import type { Metadata } from "next";
import Landing from "@/components/Landing";
export const metadata: Metadata = { title: "Sell Digital Products Online", description: "List digital products and deliver through WhatsApp." };
export default function Page() {
  return <Landing eyebrow="Sell digital products online" h1={<>Digital products, <span className="lime">delivered in conversation.</span></>} lead="List ebooks, templates, courses and more; after the order is confirmed on WhatsApp, share delivery details there." img="/images/digital.jpg" alt="Creator desk with laptop and phone" paras={["Digital products fit WhatsApp selling well: the storefront presents the product, the order confirms intent, and you deliver the file or link in the same conversation.", "Attach digital assets to products in your dashboard so delivery details stay organised per product."]} checks={["Digital product listings", "File/link delivery via WhatsApp", "Order records per product", "No customer app download"]} limits="BEEVO does not process customer payments or automate delivery in V1 — you confirm payment and send the product yourself." />;
}
