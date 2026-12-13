import Link from "next/link";
import Image from "next/image";
import { PLANS, FEATURES_ALL_PAID } from "@/lib/site";
import { BLOG_POSTS, TESTIMONIALS_PREVIEW, FAQS } from "@/lib/content";

export function PhoneMockup() {
  return (
    <div className="phone" role="img" aria-label="Preview of a BEEVO storefront on a phone: product list with an Order on WhatsApp button">
      <div className="phone-screen">
        <div className="phone-head"><b>Your Store</b><small>beevo.in/your-store · Open now</small></div>
        <div className="phone-body">
          <div className="prod"><Image className="prod-thumb" src="/images/catalogue.jpg" alt="" width={52} height={52} /><span><b>Handloom Kurta</b><small>Size M · Cotton</small></span><span className="price">₹899</span></div>
          <div className="prod"><Image className="prod-thumb" src="/images/jewellery.jpg" alt="" width={52} height={52} /><span><b>Pearl Necklace Set</b><small>Gold-plated</small></span><span className="price">₹1,499</span></div>
          <div className="prod"><Image className="prod-thumb" src="/images/clothes.jpg" alt="" width={52} height={52} /><span><b>Festive Dress</b><small>Size L · New</small></span><span className="price">₹1,299</span></div>
        </div>
        <span className="phone-cta">Order on WhatsApp →</span>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div>
          <span className="eyebrow">WhatsApp-first online store</span>
          <h1 className="h-xl" style={{ marginTop: 20 }}>Create your store.<br />Share the link.<br /><span className="lime">Get orders on WhatsApp.</span></h1>
          <p className="lead" style={{ marginTop: 16, maxWidth: 520 }}>BEEVO gives Indian sellers their own online storefront — products, variants and a checkout that hands the order to you on WhatsApp. No marketplace. No commission on your orders.</p>
          <div className="hero-ctas">
            <Link className="btn btn-lime" href="/signup/">Create your store →</Link>
            <Link className="btn btn-outline" href="/how-it-works/">See how it works</Link>
          </div>
          <div className="hero-proof"><span>✓ One default storefront theme</span><span>✓ No free plan — simple paid plans</span><span>✓ Manual renewal, no surprises</span></div>
        </div>
        <div className="hero-visual">
          <PhoneMockup />
          <div className="float-chip" style={{ top: 24, left: 0 }}>🛒 <span>New order<small>Kurta · Size M · ₹899</small></span></div>
          <div className="float-chip" style={{ bottom: 32, right: 0 }}>💬 <span>WhatsApp handoff<small>Pre-filled order summary</small></span></div>
        </div>
      </div>
    </section>
  );
}

export function Intro() {
  return (
    <section className="section">
      <div className="wrap split">
        <Image src="/images/hero-seller.jpg" alt="Indian boutique owner holding a smartphone in her store" width={640} height={400} style={{ borderRadius: 24, aspectRatio: "16/10", objectFit: "cover", width: "100%" }} />
        <div>
          <span className="eyebrow">Built for WhatsApp selling</span>
          <h2 className="h-lg" style={{ marginTop: 16 }}>Bridging the gap between your shop and your customer&apos;s WhatsApp</h2>
          <p className="lead">Customers already message you on WhatsApp. BEEVO turns that conversation into a proper store: a catalogue they can browse, options they can choose, and an order summary you can act on — without losing the conversation.</p>
          <ul className="check">
            <li>Your own store URL — beevo.in/your-store</li>
            <li>Products with photos, prices, options and variants</li>
            <li>Order summary pre-filled into WhatsApp</li>
          </ul>
          <Link className="btn btn-dark" href="/features/" style={{ marginTop: 20 }}>Explore features</Link>
        </div>
      </div>
    </section>
  );
}

export function Steps() {
  const steps = [
    ["Step 1", "🏪", "Create your store", "Sign up and set up your storefront in minutes."],
    ["Step 2", "📦", "Add your products", "Add products, categories, options and variants."],
    ["Step 3", "🔗", "Share your store link", "Put the link in your bio, posts and status."],
    ["Step 4", "💬", "Receive orders on WhatsApp", "Orders arrive as pre-filled WhatsApp messages."],
  ];
  return (
    <section className="steps section-tight">
      <div className="wrap">
        <div className="center"><span className="eyebrow">How it works</span><h2 className="h-lg" style={{ marginTop: 16 }}>From signup to first order in four steps</h2></div>
        <div className="steps-grid">
          {steps.map(([n, i, t, d]) => <div className="step" key={t}><div className="step-num">{n}</div><div className="step-icon" aria-hidden="true">{i}</div><h3>{t}</h3><p>{d}</p></div>)}
        </div>
      </div>
    </section>
  );
}

export function FeatureCards() {
  const feats = [
    ["🏪", "Store creation", "Create your own storefront with your business name, logo and WhatsApp number."],
    ["📦", "Product catalogue", "Organise products into categories with photos, descriptions and prices."],
    ["🎨", "Options & variants", "Sizes, colours and more — each variant can have its own price and stock."],
    ["💬", "WhatsApp order handoff", "Checkout builds a pre-filled order message for WhatsApp. The customer presses send."],
    ["🧾", "Order management", "See orders in one list instead of hunting through chat history."],
    ["📊", "Store analytics", "Track store visits and order activity so you know what's working."],
  ];
  return (
    <section className="section">
      <div className="wrap">
        <div className="center"><span className="eyebrow">Everything you need to sell</span><h2 className="h-lg" style={{ marginTop: 16 }}>Explore our powerful features</h2><p className="lead">Real capabilities, described honestly. No feature is listed here unless it is part of the BEEVO product plan.</p></div>
        <div className="feat-grid">
          {feats.map(([i, t, d]) => <article className="card feat" key={t}><div className="feat-icon" aria-hidden="true">{i}</div><h3>{t}</h3><p>{d}</p></article>)}
        </div>
      </div>
    </section>
  );
}

export function Stories() {
  const rows = [
    { img: "/images/catalogue.jpg", alt: "Product catalogue flat lay", icon: "🏪", t: "Your own online storefront", d: "Not a marketplace listing — your store, your URL, your customers. BEEVO has exactly one default storefront theme, so every store is fast, clean and consistent." },
    { img: "/images/clothes.jpg", alt: "Clothing rack in a boutique", icon: "🎨", t: "Flexible products and variants", d: "Define options like size and colour, then variants for each combination. A kurta in M and L can have different prices and stock levels." },
    { img: "/images/story-orders.jpg", alt: "Shop owner packing a parcel", icon: "💬", t: "Orders managed through WhatsApp", d: "The customer confirms on WhatsApp; you confirm back. BEEVO keeps the order record so packing, payment and delivery stay organised." },
  ];
  return (
    <section className="dark section on-dark">
      <div className="wrap">
        <div className="center"><span className="eyebrow">Product stories</span><h2 className="h-lg" style={{ marginTop: 16 }}>One store. Every part of selling.</h2></div>
        {rows.map((r, idx) => (
          <div className="story" key={r.t} style={{ direction: idx % 2 ? "rtl" : "ltr" }}>
            <Image src={r.img} alt={r.alt} width={640} height={400} style={{ direction: "ltr" }} />
            <div style={{ direction: "ltr" }}><div className="story-icon" aria-hidden="true">{r.icon}</div><h3 className="h-md">{r.t}</h3><p>{r.d}</p></div>
          </div>
        ))}
        <div className="center" style={{ marginTop: 24 }}><Link className="btn btn-lime" href="/pricing/">See pricing</Link> <Link className="btn btn-outline" href="/faq/">Read the FAQ</Link></div>
      </div>
    </section>
  );
}

export function Testimonials() {
  return (
    <section className="section">
      <div className="wrap">
        <div className="center"><span className="eyebrow">Seller stories</span><h2 className="h-lg" style={{ marginTop: 16 }}>What sellers will say here</h2><p className="lead">This section shows the finished layout with clearly labelled sample content. Sample testimonials are placeholders for preview only — they are not verified customers and are excluded from production until replaced and approved.</p></div>
        <div className="testi-grid">
          <div className="social-panel">
            <h3 className="h-md">Built for the way India already sells</h3>
            <p style={{ color: "var(--muted-light)" }}>WhatsApp conversations, Instagram posts, and word of mouth — BEEVO connects them to one store link.</p>
            <div className="dots" aria-hidden="true"><span className="dot">💬</span><span className="dot">📸</span><span className="dot">🏪</span><span className="dot">📦</span><span className="dot">🧾</span></div>
            <p style={{ fontSize: 13, color: "var(--muted-light)" }}>No customer counts or ratings are shown until real, approved reviews exist.</p>
          </div>
          <div className="card testi-card">
            <div className="stars" aria-label="Sample star rating">★★★★★</div>
            <blockquote>“{TESTIMONIALS_PREVIEW[0].quote}”</blockquote>
            <div className="testi-who"><span className="avatar" aria-hidden="true">S</span><span><b>{TESTIMONIALS_PREVIEW[0].name}</b><br /><small style={{ color: "var(--muted)" }}>{TESTIMONIALS_PREVIEW[0].role}</small></span></div>
            <span className="preview-flag">⚠ Preview only — sample testimonial, not a verified customer</span>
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
        <div className="center"><span className="eyebrow">Resources</span><h2 className="h-lg" style={{ marginTop: 16 }}>Stay ahead with our latest articles</h2></div>
        <div className="articles">
          {BLOG_POSTS.map((p) => (
            <article className="card article" key={p.slug}>
              <Image src={p.image} alt={p.imageAlt} width={640} height={360} />
              <div className="article-body"><span className="meta">{p.category} · Preview</span><h3>{p.title}</h3><p>{p.excerpt}</p><Link className="read-more" href={`/blog/${p.slug}/`}>Read more →</Link></div>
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
            <div className="hero-ctas"><Link className="btn btn-lime" href="/signup/">Create your store</Link><Link className="btn btn-outline" href="/pricing/">View pricing</Link></div>
          </div>
          <ul className="cta-points"><li>🏪 One store per seller account</li><li>💬 Orders handed off to WhatsApp</li><li>💳 Razorpay only for your subscription</li><li>🔒 One default storefront theme</li></ul>
        </div>
      </div>
    </section>
  );
}

export function Pricing() {
  return (
    <section className="section">
      <div className="wrap">
        <div className="center"><span className="eyebrow">Pricing</span><h2 className="h-lg" style={{ marginTop: 16 }}>Simple, honest pricing</h2><p className="lead">{FEATURES_ALL_PAID}</p></div>
        <div className="price-grid">
          {PLANS.map((p) => (
            <article className={`card price-card ${p.id === "quarterly" ? "featured" : ""}`} key={p.id}>
              {p.badge && <span className="badge">{p.badge}</span>}
              <h3>{p.name}</h3><div className="price-val">{p.priceLabel}<small style={{ fontSize: 15, color: "var(--muted)" }}> {p.per}</small></div>
              <p style={{ color: "var(--muted)" }}>{p.blurb}</p>
              <ul className="check"><li>Full storefront + catalogue</li><li>Options &amp; variants</li><li>WhatsApp order handoff</li><li>Order management</li></ul>
              <Link className={`btn ${p.id === "quarterly" ? "btn-lime" : "btn-dark"}`} href="/signup/" style={{ width: "100%", marginTop: 16 }}>Create your store</Link>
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
        <div className="center"><span className="eyebrow">FAQ</span><h2 className="h-lg" style={{ marginTop: 16 }}>Frequently asked questions</h2></div>
        <div className="faq" style={{ marginTop: 32 }}>
          {FAQS.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
        </div>
      </div>
    </section>
  );
}
