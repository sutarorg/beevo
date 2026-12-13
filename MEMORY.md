# BEEVO — Memory

## Phase 1 of 6 — COMPLETE (marketing foundation)
Date: 2026-12-13 · Branch: `arena/cc6ece87-beevo`

### What works
- Next.js 16.5 + React 19 + TypeScript App Router site, production build passing.
- All 21 routes: `/`, 7 landing pages (online-store-builder, whatsapp-store-builder, for-instagram-sellers, for-small-business, sell-clothes-online, sell-jewellery-online, sell-digital-products-online), /features/, /pricing/, /how-it-works/, /faq/, /about/, /contact/, /blog/, /blog/[slug] (2 preview articles), /privacy/, /terms/, /refund-policy/, /acceptable-use/, /signup/, /login/, plus sitemap/robots/404.
- Design system in `app/globals.css` (deep green #0B3D2E, lime #B8F135) reverse-engineered from the reference image; section sequence matches (hero → intro → steps → features → dark stories → testimonials → articles → CTA → footer).
- 8 original AI-generated images in `public/images/` (see ASSET_MANIFEST.md). Hero product visual is a real HTML phone mockup.
- Pricing shows exact ₹299 / ₹799 / ₹2,499; plans in integer paise in `lib/site.ts`, unit-tested.
- Testimonials + blog are `previewOnly` — no fake customers, stats, or review schema.
- Docs: RESEARCH, ARCHITECTURE, DATABASE_SCHEMA, API_CONTRACTS, SECURITY, QA_MATRIX, DESIGN_SPEC, ASSET_MANIFEST + DEPLOYMENT.md + `.env.example` + initial SQL migration.
- Tests: Vitest unit (7 passing). Playwright e2e written for all routes but could not run in sandbox (browser CDN blocked, no system browser) — verified instead via HTTP checks against `next start`: 26/26 routes correct incl. pricing, preview flags, sitemap/robots/404. Run `npm run test:e2e` in CI.
- Fixed a trailing-slash redirect loop on /signup/ + /login/ (now `trailingSlash: true`).
- **Design accuracy pass (user feedback):** switched to Plus Jakarta Sans (self-hosted), removed ALL emojis (verified by grep) in favour of an inline SVG icon set (`components/Icons.tsx`), and rebuilt sections to match reference geometry: hero collage with overlapping cards + store-link card, intro collage with 2 circular badges, steps with dashed connector, feature cards with numbers + dark highlighted card, dark stories as browser-chrome HTML product mocks, testimonial icon ring + avatar stack, article date-style badges, footer NEED SUPPORT + circular arrow. Re-verified 20/20 routes + 7/7 unit tests.

### What remains (honest)
- Signup/login/contact forms validate in the browser only — no backend, no email sending yet.
- No Supabase project provisioned; migration is design-only until Phase 2.
- No Razorpay/Resend integration yet.
- Legal pages are Phase 1 drafts needing authorised review before production.

### Content expansion (user request)
- New `/use-cases/` hub + 5 sub-pages (instagram-sellers, small-business, clothes, jewellery, digital-products) via shared `UseCase` component. Old `/for-*` + `/sell-*` routes 308-redirect to them; `/online-store-builder` → `/features/`, `/whatsapp-store-builder` → `/how-it-works/`.
- Enriched unique `/features/` (6 detailed feature blocks + honest V1 limits), `/how-it-works/` (4 detailed steps + post-order flow), `/about/`, `/contact/`, and full legal pages (privacy/terms/refund/acceptable-use).
- Blog now has **10 long-form SEO articles** (`lib/articles.ts`): the 8 requested (Tradly vs BEEVO, Dukaan vs BEEVO, Shopify vs BEEVO, Best Tradly Alternatives, Best Store Builders for WhatsApp Sellers, Instamojo vs BEEVO, BEEVO vs WATI, How to Create an Online Store + WhatsApp Orders) + 2 originals. Each has keywords, comparison tables, FAQ, and Article+FAQPage JSON-LD. Competitor content is directional with verify-on-official-site disclaimers — no fabricated competitor pricing/stats.
- 4 new AI images (compare-phones, sellers-market, store-setup, alternatives). 34 routes build; 33/33 HTTP checks pass incl. redirects + JSON-LD.

### Phase 2 must implement
1. Provision Supabase project; apply + review `001_initial_schema.sql`; write RLS policies.
2. Supabase Auth signup/login wired to `/signup/` + `/login/`; profile + one store + storefront_settings provisioning.
3. Dashboard: categories, products, images (Storage), options/variants.
4. Public storefront `/s/[slug]` using the single default theme; publish/unpublish.
5. Replace preview testimonials/blog with real, approved content before production.
