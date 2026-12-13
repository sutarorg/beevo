import Link from "next/link";
import { SITE } from "@/lib/site";

const COLS: [string, [string, string][]][] = [
  ["Product", [["Features", "/features/"], ["Pricing", "/pricing/"], ["How it works", "/how-it-works/"], ["FAQ", "/faq/"]]],
  ["Company", [["About", "/about/"], ["Contact", "/contact/"], ["Blog", "/blog/"]]],
  ["Use cases", [["Instagram sellers", "/for-instagram-sellers/"], ["Small business", "/for-small-business/"], ["Clothes", "/sell-clothes-online/"], ["Jewellery", "/sell-jewellery-online/"], ["Digital products", "/sell-digital-products-online/"]]],
  ["Account", [["Login", "/login/"], ["Create your store", "/signup/"], ["Privacy", "/privacy/"], ["Terms", "/terms/"], ["Refund policy", "/refund-policy/"], ["Acceptable use", "/acceptable-use/"]]],
];

export default function Footer() {
  return (
    <footer>
      <div className="wrap">
        <div className="foot-grid">
          <div>
            <Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">B</span> BEEVO</Link>
            <p className="foot-desc" style={{ marginTop: 16 }}>WhatsApp-first online-store builder for Indian small businesses, independent sellers, creators and Instagram sellers. One store, one link, orders on WhatsApp.</p>
            <p style={{ marginTop: 12 }}><a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a></p>
          </div>
          {COLS.map(([title, links]) => (
            <nav key={title} aria-label={title}><h4>{title}</h4>{links.map(([l, h]) => <Link key={h} href={h}>{l}</Link>)}</nav>
          ))}
        </div>
        <div className="support-cta">
          <h3>Need support? Talk to us.</h3>
          <Link className="btn btn-lime" href="/contact/">Contact BEEVO</Link>
          <Link className="arrow-btn" href="/contact/" aria-label="Go to contact page">↗</Link>
        </div>
        <div className="legal">
          <span>© {new Date().getFullYear()} BEEVO · beevo.in · All rights reserved.</span>
          <Link href="/privacy/">Privacy Policy</Link>
          <Link href="/terms/">Terms of Service</Link>
        </div>
      </div>
    </footer>
  );
}
