import type { Metadata } from "next";
import Landing from "@/components/Landing";
export const metadata: Metadata = { title: "For Instagram Sellers", description: "Replace your link-in-bio with a real store link that can take orders." };
export default function Page() {
  return <Landing eyebrow="For Instagram sellers" h1={<>Your bio link, <span className="lime">upgraded to a store.</span></>} lead="Point your Instagram bio to a BEEVO storefront where followers can browse, choose variants and order on WhatsApp." img="/images/blog-instagram.jpg" alt="Instagram seller photographing products" paras={["Instagram sellers live on DMs and bio links. A link-in-bio page shows photos; a store shows products with prices, sizes and stock — and builds the order for you.", "Each post can link to a product, your bio links to the store, and every order lands in WhatsApp where your customers already are."]} checks={["One store link for your bio", "Product pages for post links", "Variants for size and colour", "Orders on WhatsApp"]} limits="BEEVO is not an Instagram integration — you paste your store link into Instagram yourself." />;
}
