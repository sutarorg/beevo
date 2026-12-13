import Link from "next/link";
import Image from "next/image";
import { PLANS, FEATURES_ALL_PAID } from "@/lib/site";
import { TESTIMONIALS_PREVIEW, FAQS } from "@/lib/content";
import { ARTICLES } from "@/lib/articles";
import SubscriptionPurchase from "@/components/SubscriptionPurchase";
import {
  IconStore, IconPackage, IconLink, IconMessage, IconBag, IconChart, IconCheck,
  IconArrowRight, IconArrowUpRight, IconCamera, IconLayers, IconShield, IconZap,
  IconUsers, IconFile, IconShare, IconPhone, IconGlobe, IconGrid, IconReceipt,
  IconPalette, BrandMark,
} from "@/components/Icons";

const Deco = () => (
  <svg className="hero-deco" style={{ left: -60, bottom: -40, width: 420, height: 240 }} viewBox="0 0 420 240" fill="none" aria-hidden="true">
    <path d="M-20 240 C 120 120, 220 200, 440 40" stroke="rgba(255,255,255,.14)" strokeWidth="1.5" />
    <path d="M-20 200 C 140 90, 260 170, 440 0" stroke="rgba(255,255,255,.09)" strokeWidth="1.5" />
    <path d="M-20 160 C 160 60, 300 140, 440 -40" stroke="rgba(184,241,53,.18)" strokeWidth="1.5" />
  </svg>
);

export function Hero() {
  return (
    <section className="hero">
      <Deco />
      <div className="wrap hero-grid">
        <div>
          <span className="eyebrow"><IconZap /> WhatsApp-first online store</span>
          <h1 className="h-xl" style={{ marginTop: 20 }}>Create your store.<br />Share the link.<br /><span className="lime">Get orders on WhatsApp.</span></h1>
          <p className="lead" style={{ marginTop: 14, maxWidth: 500 }}>BEEVO gives Indian sellers their own online storefront — products, variants and a checkout that hands the order to you on WhatsApp. No marketplace. No commission on your orders.</p>
          <div className="hero-ctas">
            <Link className="btn btn-lime" href="/signup/">Create your store <IconArrowRight /></Link>
            <Link className="btn btn-outline" href="/how-it-works/">See how it works</Link>
          </div>
          <div className="hero-proof">
            <span><IconCheck /> One default storefront theme</span>
            <span><IconCheck /> Simple paid plans</span>
            <span><IconCheck /> No free trial</span>
          </div>
        </div>
        <div className="collage">
          <Image className="collage-main" src="/images/hero-seller.jpg" alt="Indian boutique owner holding a smartphone in her store" width={640} height={496} priority />
          <Image className="collage-sub" style={{ width: 150, left: -18, bottom: -22 }} src="/images/catalogue.jpg" alt="" width={150} height={110} />
          <div className="chip" style={{ top: -16, right: 6 }}><span className="ic"><IconBag /></span><span>New order<small>Kurta · Size M · ₹899</small></span></div>
          <div className="chip" style={{ bottom: 34, right: -8 }}><span className="ic"><IconMessage /></span><span>WhatsApp handoff<small>Pre-filled order summary</small></span></div>
          <div className="link-card" style={{ bottom: -20, left: 90 }}><span className="ic"><IconLink /></span><span><b>beevo.in/your-store</b><small>Your store link — share anywhere</small></span></div>
        </div>
      </div>
    </section>
  );
}

export function Intro() {
  return (
    <section className="section">
      <div className="wrap split">
        <div className="collage">
          <Image className="collage-main" src="/images/catalogue.jpg" alt="Product catalogue flat lay" width={640} height={496} />
          <Image className="collage-sub" style={{ width: 168, left: -14, bottom: -24 }} src="/images/jewellery.jpg" alt="" width={168} height={124} />
          <Image className="collage-sub" style={{ width: 150, right: -10, bottom: 40 }} src="/images/clothes.jpg" alt="" width={150} height={111} />
        </div>
        <div>
          <span className="eyebrow"><IconGlobe /> Built for WhatsApp selling</span>
          <h2 className="h-lg" style={{ marginTop: 16 }}>Bridging the gap between your shop and your customer&apos;s WhatsApp</h2>
          <p className="lead">Customers already message you on WhatsApp. BEEVO turns that conversation into a proper store: a catalogue they can browse, options they can choose, and an order summary you can act on — without losing the conversation.</p>
          <div className="badges-2">
            <div className="badge-circ"><span className="ring2"><IconLink /></span><span><b>One store link</b><small>beevo.in/your-store</small></span></div>
            <div className="badge-circ"><span className="ring2"><IconMessage /></span><span><b>WhatsApp orders</b><small>Pre-filled summary</small></span></div>
          </div>
          <Link className="btn btn-lime" href="/features/">Explore features <IconArrowRight /></Link>
        </div>
      </div>
    </section>
  );
}

export function Steps() {
  const steps = [
    { icon: IconStore, t: "Create your store", d: "Sign up and set up your storefront in minutes." },
    { icon: IconPackage, t: "Add your products", d: "Add products, categories, options and variants." },
    { icon: IconLink, t: "Share your store link", d: "Put the link in your bio, posts and status." },
    { icon: IconMessage, t: "Receive orders on WhatsApp", d: "Orders arrive as pre-filled WhatsApp messages." },
  ];
  return (
    <section className="steps section-tight">
      <div className="wrap">
        <div className="center"><span className="eyebrow"><IconZap /> How it works</span><h2 className="h-lg" style={{ marginTop: 14 }}>From signup to first order in four steps</h2></div>
        <div className="steps-grid">
          {steps.map((s, i) => (
            <div className={`step ${i === 2 ? "active" : ""}`} key={s.t}>
              <div className="step-num">Step {String(i + 1).padStart(2, "0")}</div>
              <div className="step-icon"><s.icon /></div>
              <h3>{s.t}</h3><p>{s.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FeatureCards() {
  const feats = [
    { icon: IconStore, t: "Store creation", d: "Create your own storefront with your business name, logo and WhatsApp number." },
    { icon: IconMessage, t: "WhatsApp order handoff", d: "Checkout builds a pre-filled order message for WhatsApp. The customer presses send.", dark: true },
    { icon: IconPackage, t: "Product catalogue", d: "Organise products into categories with photos, descriptions and prices." },
    { icon: IconPalette, t: "Options & variants", d: "Sizes, colours and more — each variant can have its own price and stock." },
    { icon: IconReceipt, t: "Order management", d: "See orders in one list instead of hunting through chat history." },
    { icon: IconChart, t: "Store analytics", d: "Track store visits and order activity so you know what's working." },
  ];
  return (
    <section className="section">
      <div className="wrap">
        <div className="center"><span className="eyebrow"><IconGrid /> Everything you need to sell</span><h2 className="h-lg" style={{ marginTop: 14 }}>Explore our powerful features</h2><p className="lead">Real capabilities, described honestly. No feature is listed here unless it is part of the BEEVO product plan.</p></div>
        <div className="feat-grid">
          {feats.map((f, i) => (
            <article className={`card feat ${f.dark ? "dark" : ""}`} key={f.t}>
              <div className="feat-icon"><f.icon /></div>
              <h3>{f.t}</h3><p>{f.d}</p>
              <div className="feat-foot"><span className="num">{String(i + 1).padStart(2, "0")}</span><span className="ic"><IconArrowUpRight /></span></div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function BrowserMock({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <div className="browser">
      <div className="browser-bar"><i /><i /><i /><span className="browser-url">{url}</span></div>
      <div className="browser-body">{children}</div>
    </div>
  );
}

export function Stories() {
  return (
    <section className="dark section on-dark">
      <div className="wrap">
        <div className="center"><span className="eyebrow"><IconLayers /> Product stories</span><h2 className="h-lg" style={{ marginTop: 14 }}>One store. Every part of selling.</h2><p className="lead" style={{ maxWidth: 660, margin: "14px auto 0" }}>Illustrative UI previews for the product direction — not customer screenshots or live store data.</p></div>

        <div className="story">
          <div>
            <div className="story-icon"><IconStore /></div>
            <h3 className="h-md">Your own online storefront</h3>
            <p>Not a marketplace listing — your store, your URL, your customers. BEEVO has exactly one default storefront theme, so every store is fast, clean and consistent.</p>
            <Link className="story-link" href="/online-store-builder/">See the storefront <IconArrowRight /></Link>
          </div>
          <BrowserMock url="beevo.in/your-store">
            <div className="mock-head"><BrandMark size={30} /><span><b>Your Store</b><small>Catalogue published · WhatsApp orders</small></span></div>
            <div className="mock-grid">
              <div className="mock-item"><Image src="/images/catalogue.jpg" alt="" width={160} height={115} /><b>Handloom Kurta</b><small>Cotton · 3 colours</small><div className="pr">₹899</div></div>
              <div className="mock-item"><Image src="/images/jewellery.jpg" alt="" width={160} height={115} /><b>Pearl Necklace Set</b><small>Gold-plated</small><div className="pr">₹1,499</div></div>
              <div className="mock-item"><Image src="/images/clothes.jpg" alt="" width={160} height={115} /><b>Festive Dress</b><small>New arrival</small><div className="pr">₹1,299</div></div>
            </div>
          </BrowserMock>
        </div>

        <div className="story">
          <BrowserMock url="beevo.in/your-store/products/kurta">
            <div className="mock-head"><BrandMark size={30} /><span><b>Handloom Kurta</b><small>Size &amp; colour variants</small></span></div>
            <div className="mock-opts"><span>Size S</span><span className="on">Size M</span><span>Size L</span><span>Size XL</span></div>
            <div className="mock-opts"><span className="on">Teal</span><span>Maroon</span><span>Mustard</span></div>
            <div className="mock-row"><span>Variant: M · Teal</span><span className="st">In stock</span></div>
            <div className="mock-row"><span>Price</span><span className="st">₹899</span></div>
          </BrowserMock>
          <div>
            <div className="story-icon"><IconPalette /></div>
            <h3 className="h-md">Flexible products and variants</h3>
            <p>Define options like size and colour, then variants for each combination. A kurta in M and L can have different prices and stock levels.</p>
            <Link className="story-link" href="/sell-clothes-online/">See variants in action <IconArrowRight /></Link>
          </div>
        </div>

        <div className="story">
          <div>
            <div className="story-icon"><IconMessage /></div>
            <h3 className="h-md">Orders managed through WhatsApp</h3>
            <p>The customer confirms on WhatsApp; you confirm back. BEEVO keeps the order record so packing, payment and delivery stay organised.</p>
            <Link className="story-link" href="/how-it-works/">How ordering works <IconArrowRight /></Link>
          </div>
          <BrowserMock url="beevo.in/dashboard/orders">
            <div className="mock-head"><BrandMark size={30} /><span><b>Orders</b><small>Today&apos;s orders</small></span></div>
            <div className="mock-row"><span>Kurta · M · Teal × 1</span><span className="st new">New</span></div>
            <div className="mock-row"><span>Pearl Necklace Set × 1</span><span className="st">Confirmed</span></div>
            <div className="mock-row"><span>Festive Dress · L × 2</span><span className="st">Confirmed</span></div>
            <div className="mock-wa"><span className="ic"><IconMessage /></span><span>Order summary pre-filled in WhatsApp — customer presses send.</span></div>
          </BrowserMock>
        </div>

        <div className="trust-strip">
          <span><IconCheck /> Same features on every plan</span>
          <span><IconCheck /> ₹299 / ₹799 / ₹2,499 — no free trial</span>
          <span><IconCheck /> Manual renewal, no surprises</span>
        </div>
        <div className="center" style={{ marginTop: 26 }}>
          <Link className="btn btn-lime" href="/pricing/">See pricing <IconArrowRight /></Link>{" "}
          <Link className="btn btn-outline" href="/faq/">Read the FAQ</Link>
        </div>
      </div>
    </section>
  );
}

export function Testimonials() {
  const ring = [IconMessage, IconCamera, IconStore, IconPackage, IconUsers, IconShare, IconPhone, IconGlobe];
  return (
    <section className="section">
      <div className="wrap">
        <div className="center"><span className="eyebrow"><IconUsers /> Seller stories</span><h2 className="h-lg" style={{ marginTop: 14 }}>What sellers will say here</h2><p className="lead">This section shows the finished layout with clearly labelled sample content. Sample testimonials are placeholders for preview only — they are not verified customers and are excluded from production until replaced and approved.</p></div>
        <div className="testi-grid">
          <div className="social-panel">
            <h3 className="h-md">Built for the way India already sells</h3>
            <p style={{ color: "var(--muted-light)", fontSize: 14.5 }}>WhatsApp conversations, Instagram posts, and word of mouth — BEEVO connects them to one store link.</p>
            <div className="ring" aria-hidden="true">
              {ring.slice(0, 3).map((I, i) => <span className="rc" key={i}><I /></span>)}
              <span className="rc"><IconBag /></span><span className="rc core"><IconStore /></span><span className="rc"><IconChart /></span>
              {ring.slice(3, 5).map((I, i) => <span className="rc" key={i}><I /></span>)}
              <span className="rc"><IconLink /></span><span className="rc"><IconShield /></span>
            </div>
            <p style={{ fontSize: 12.5, color: "var(--muted-light)" }}>No customer counts or ratings are shown until real, approved reviews exist.</p>
          </div>
          <div style={{ display: "flex", gap: 16, alignItems: "stretch" }}>
            <div className="card testi-card" style={{ flex: 1 }}>
              <div className="preview-quote-label"><IconShield /> Preview quote layout — no rating</div>
              <blockquote>&ldquo;{TESTIMONIALS_PREVIEW[0].quote}&rdquo;</blockquote>
              <div className="testi-who"><span className="avatar" aria-hidden="true">S</span><span><b>{TESTIMONIALS_PREVIEW[0].name}</b><br /><small style={{ color: "var(--muted)" }}>{TESTIMONIALS_PREVIEW[0].role}</small></span></div>
              <span className="preview-flag"><IconShield /> Preview only — sample testimonial, not a verified customer</span>
            </div>
            <div className="avatar-stack" aria-hidden="true">
              <span className="avatar">A</span><span className="avatar">R</span><span className="avatar">P</span><span className="avatar">K</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Articles() {
  return (
    <section className="section" style={{ background: "var(--bg-soft)" }}>
      <div className="wrap">
        <div className="center"><span className="eyebrow"><IconFile /> Resources</span><h2 className="h-lg" style={{ marginTop: 14 }}>Stay ahead with our latest articles</h2></div>
        <div className="articles">
          {ARTICLES.slice(0, 2).map((p) => (
            <article className="card article" key={p.slug}>
              <div className="article-img">
                <Image src={p.image} alt={p.imageAlt} width={640} height={360} />
                <span className="date-badge">{p.category.split(" ")[0]}<br />Guide</span>
              </div>
              <div className="article-body">
                <span className="meta"><span className="cat">{p.category}</span> Preview content</span>
                <h3>{p.title}</h3><p>{p.excerpt}</p>
                <Link className="read-more" href={`/blog/${p.slug}/`}>Read more <IconArrowRight /></Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CtaPanel() {
  return (
    <section className="section-tight">
      <div className="wrap">
        <div className="cta-panel">
          <div>
            <h2 className="h-lg">Stay in touch, effortlessly.<br />Join BEEVO now.</h2>
            <p className="lead">Create your store today and share your link tomorrow. Simple paid plans — ₹299/month, ₹799/3 months, ₹2,499/12 months.</p>
            <div className="hero-ctas"><Link className="btn btn-lime" href="/signup/">Create your store <IconArrowRight /></Link><Link className="btn btn-outline" href="/pricing/">View pricing</Link></div>
          </div>
          <ul className="cta-points">
            <li><span className="ic"><IconStore /></span> One store per seller account</li>
            <li><span className="ic"><IconMessage /></span> Orders handed off to WhatsApp</li>
            <li><span className="ic"><IconShield /></span> Razorpay only for your subscription</li>
            <li><span className="ic"><IconLayers /></span> One default storefront theme</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

export function Pricing() {
  return (
    <section className="section">
      <div className="wrap">
        <div className="center"><span className="eyebrow"><IconZap /> Pricing</span><h2 className="h-lg" style={{ marginTop: 14 }}>Simple, honest pricing</h2><p className="lead">{FEATURES_ALL_PAID}</p></div>
        <div className="price-grid">
          {PLANS.map((p) => (
            <article className={`card price-card ${p.id === "quarterly" ? "featured" : ""}`} key={p.id}>
              {p.badge && <span className="badge">{p.badge}</span>}
              <h3>{p.name}</h3><div className="price-val">{p.priceLabel}<small style={{ fontSize: 15, color: "var(--muted)" }}> {p.per}</small></div>
              <p style={{ color: "var(--muted)" }}>{p.blurb}</p>
              <ul className="check"><li>Full storefront + catalogue</li><li>Options &amp; variants</li><li>WhatsApp order handoff</li><li>Order management</li></ul>
              <SubscriptionPurchase plan={p} />
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Faq() {
  return (
    <section className="section" style={{ background: "var(--bg-soft)" }}>
      <div className="wrap prose" style={{ margin: "0 auto" }}>
        <div className="center"><span className="eyebrow"><IconFile /> FAQ</span><h2 className="h-lg" style={{ marginTop: 14 }}>Frequently asked questions</h2></div>
        <div className="faq" style={{ marginTop: 30 }}>
          {FAQS.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
        </div>
      </div>
    </section>
  );
}
