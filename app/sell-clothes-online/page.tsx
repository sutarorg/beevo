import type { Metadata } from "next";
import Landing from "@/components/Landing";
export const metadata: Metadata = { title: "Sell Clothes Online", description: "Clothing storefronts with sizes, colours and variants." };
export default function Page() {
  return <Landing eyebrow="Sell clothes online" h1={<>Sizes, colours, variants — <span className="lime">handled.</span></>} lead="List kurtas, dresses and more with size and colour variants, each with its own price and stock." img="/images/clothes.jpg" alt="Clothing rack in a boutique" paras={["Clothing needs variants: the same kurta in M and L is two different things to a customer. BEEVO lets you define options (size, colour) and variants for each combination.", "Photos, prices and stock per variant mean fewer 'is this available?' messages and cleaner orders."]} checks={["Size and colour variants", "Per-variant price and stock", "Category browsing (kurtas, dresses…)", "WhatsApp order summary with variant details"]} limits="Size charts and returns are handled by you in the WhatsApp conversation, as today." />;
}
