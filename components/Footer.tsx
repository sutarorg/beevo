import Link from "next/link";
import { SITE } from "@/lib/site";
import { BrandMark, IconArrowUpRight, IconPhone } from "@/components/Icons";

const COLS: [string, [string, string][]][] = [
  ["Product", [["Features", "/features/"], ["Pricing", "/pricing/"], ["How it works", "/how-it-works/"], ["FAQ", "/faq/"]]],
  ["Company", [["About", "/about/"], ["Contact", "/contact/"], ["Blog", "/blog/"]]],
  ["Use cases", [["All use cases", "/use-cases/"], ["Instagram sellers", "/use-cases/instagram-sellers/"], ["Small business", "/use-cases/small-business/"], ["Clothes", "/use-cases/clothes/"], ["Jewellery", "/use-cases/jewellery/"], ["Digital products", "/use-cases/digital-products/"]]],
  ["Account", [["Login", "/login/"], ["Create your store", "/signup/"], ["Privacy", "/privacy/"], ["Terms", "/terms/"], ["Refund policy", "/refund-policy/"], ["Acceptable use", "/acceptable-use/"]]],
];

export default function Footer() {
  return (
    <footer>
      <div className="wrap">
        <div className="foot-grid">
          <div>
            <Link className="brand" href="/"><BrandMark /> BEEVO</Link>
            <p className="foot-desc">WhatsApp-first online-store builder for Indian small businesses, independent sellers, creators and Instagram sellers. One store, one link, orders on WhatsApp.</p>
            <p style={{ marginTop: 14, display: "flex", gap: 8, alignItems: "center" }}><IconPhone width={15} height={15} /> <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a></p>
          </div>
          {COLS.map(([title, links]) => (
            <nav key={title} aria-label={title}><h4>{title}</h4>{links.map(([l, h]) => <Link key={h} href={h}>{l}</Link>)}</nav>
          ))}
        </div>
        <div className="support-cta">
          <h3>NEED SUPPORT</h3>
          <Link className="btn btn-lime" href="/contact/">Contact BEEVO</Link>
          <Link className="arrow-btn" href="/contact/" aria-label="Go to contact page"><IconArrowUpRight /></Link>
        </div>
        <div className="legal">
          <span>© {new Date().getFullYear()} BEEVO · beevo.in · All rights reserved.</span>
          <span className="sp"><Link href="/privacy/">Privacy Policy</Link><Link href="/terms/">Terms of Service</Link></span>
        </div>
      </div>
    </footer>
  );
}
