import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { CtaPanel } from "@/components/Sections";
import { IconArrowRight, IconArrowUpRight, IconCamera, IconStore, IconPackage, IconPalette, IconFile, IconUsers } from "@/components/Icons";

export const metadata: Metadata = { title: { absolute: "Use Cases" }, description: "See how Instagram sellers, small businesses, clothing brands, jewellers and digital creators can take orders through BEEVO.", keywords: ["online store for Indian sellers", "WhatsApp selling use cases", "small seller website"] };

const CASES = [
  { href: "/use-cases/instagram-sellers/", icon: IconCamera, img: "/images/blog-instagram.jpg", alt: "Instagram seller photographing products", t: "Instagram sellers", d: "Turn your bio link into a store that can take orders — product pages for every post, variants for every size." },
  { href: "/use-cases/small-business/", icon: IconStore, img: "/images/hero-seller.jpg", alt: "Small business owner in her boutique", t: "Small business", d: "Your shop, now online. A catalogue your regulars can browse, orders on your existing WhatsApp." },
  { href: "/use-cases/clothes/", icon: IconPackage, img: "/images/clothes.jpg", alt: "Clothing rack in a boutique", t: "Clothes", d: "Sizes, colours and variants handled — each combination with its own price and stock." },
  { href: "/use-cases/jewellery/", icon: IconPalette, img: "/images/jewellery.jpg", alt: "Gold and pearl jewellery on green velvet", t: "Jewellery", d: "Show every detail in close-up, then confirm the exact piece in conversation." },
  { href: "/use-cases/digital-products/", icon: IconFile, img: "/images/digital.jpg", alt: "Creator desk with laptop and phone", t: "Digital products", d: "List ebooks, templates and courses; deliver files and links in the same WhatsApp chat." },
];

export default function Page() {
  return (<>
    <section className="hero"><div className="wrap" style={{ padding: "64px 0" }}><span className="eyebrow"><IconUsers /> Use cases</span><h1 className="h-xl" style={{ marginTop: 20 }}>Built for the way<br /><span className="lime">you already sell.</span></h1><p className="lead" style={{ marginTop: 14, maxWidth: 600 }}>Different sellers, same workflow: a browsable store, a shareable link, and orders that land on WhatsApp. Pick your use case.</p><div className="hero-ctas"><Link className="btn btn-lime" href="/signup/">Create your store <IconArrowRight /></Link></div></div></section>
    <section className="section"><div className="wrap"><div className="articles" style={{ marginTop: 0 }}>
      {CASES.map((c) => (
        <article className="card article" key={c.href}>
          <div className="article-img"><Image src={c.img} alt={c.alt} width={640} height={360} /></div>
          <div className="article-body">
            <span className="feat-icon" style={{ marginBottom: 12 }}><c.icon /></span>
            <h3>{c.t}</h3><p>{c.d}</p>
            <Link className="read-more" href={c.href}>Explore use case <IconArrowUpRight /></Link>
          </div>
        </article>
      ))}
    </div></div></section>
    <CtaPanel />
  </>);
}
