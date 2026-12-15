# BEEVO — Design Spec (reverse-engineered from reference)

## Tokens (source of truth: `app/globals.css`)
| Token | Value | Use |
|---|---|---|
| --green-950 | #06231A | Hero/footer darkest |
| --green-900 | #0B3D2E | Primary brand background |
| --green-800 | #0E4A37 | Hover / dark sections |
| --lime | #B8F135 | Primary actions, active states |
| --lime-soft | #EAFBCC | Icon surfaces, accents |
| --ink | #10201A | Headings/body |
| --muted | #5A6B63 | Supporting text |
| --bg-soft | #F4F6F3 | Alternating light sections |
| --bg-grey | #EEF1ED | Steps band |
| Radii | 10 / 16 / 24 / pill | Cards 24, buttons pill |
| Max width | 1200px | Content wrap |
| Breakpoints | 960px, 560px | Tablet / mobile |

Typography: **Plus Jakarta Sans** (self-hosted via `@fontsource/plus-jakarta-sans`, weights 400–800) — geometric sans matching the reference's rounded, ExtraBold headings. H1 clamp(36–58px), H2 clamp(28–40px), tight letter-spacing (−.025em) on headings; body 500 weight, 14–16.5px. Icons: inline SVG stroke set (`components/Icons.tsx`) — **no emojis anywhere** (verified by grep in QA).

## Section geometry (matches reference sequence)
1. Dark hero: nav integrated, eyebrow pill, 3-line headline with lime phrase, 2 CTAs, product visual right with floating chips, curved deco.
2. Light intro: image left, eyebrow+heading+CTA right.
3. Light-grey 4-step band: numbered, circular icon, title.
4. White feature grid: centred pill+heading, 3×2 cards, lime icon tiles, bottom accent bar.
5. Dark feature stories: centred eyebrow+heading, 3 alternating rows, lime icons, closing CTA.
6. Testimonials: social panel left, quote card right, stars, avatar, preview flag.
7. Articles: 2 editorial cards, image with meta, lime read-more.
8. CTA panel: large rounded dark panel, headline left, feature chips right.
9. Footer: brand+columns, support headline + circular arrow, legal bar.

## Responsive
- Desktop: as above. Tablet (≤960px): hero/story/testimonial/article/CTA stack to 1 column; feature+price grids 2-col; steps 2-col; nav collapses to burger menu; floating chips hidden.
- Mobile (≤560px): all grids 1-col; hero CTAs full-width; footer 1-col; section padding 64px.
- Verified with Playwright (chromium + Pixel 7) — see QA_MATRIX.md.

## Accessibility
Skip link, focus-visible lime outline, semantic landmarks, alt text on all images, `prefers-reduced-motion` support, contrast: white on #0B3D2E (AAA), #06231A on #B8F135 (AAA).

## Phase 3 seller workspace

Product and category pages preserve the same Plus Jakarta Sans, forest/lime tokens, rounded cards and pill buttons. `ProductManager`, `ProductEditor`, `ProductDetailManager` and `CategoriesManager` use inline SVG icons from `components/Icons.tsx`; no emoji or generated decorative imagery is introduced.

- `/dashboard/products/` uses a responsive product-card grid, search field and publication filters.
- Product detail uses stacked cards for core details, integer-paise pricing/availability, private image controls, private digital assets, relational seller-defined options, variant/inventory table, informational attributes and customer input fields.
- `/dashboard/categories/` uses a two-column desktop layout that stacks on mobile, with accessible labels, status badges, inline edit, archive/restore and keyboard-visible reorder controls.
- Product/media tables scroll rather than overflow on narrow screens; all mutations expose disabled/loading and status/error states. Image alt text comes from sanitized seller metadata and signed URLs are seller-only.
- Public `/store/{slug}/` shows only eligible persisted products. Product Studio may choose one of three server-allowlisted presentation templates (`standard`, `gallery`, `minimal`); sellers cannot inject HTML/CSS/JavaScript. It provides a truthful WhatsApp enquiry handoff and does not promise automatic digital delivery.

## Phase 4 public storefront and order workspace

Phase 4 keeps the Phase 1/3 design system: Plus Jakarta Sans, forest/lime palette, rounded cards, pill buttons, inline SVG icons and the same 960px/560px responsive breakpoints. There is one shared storefront implementation with three bounded Product Studio presentation classes; there are no arbitrary theme IDs, custom templates or seller-authored markup.

- `/store/{slug}/` uses a dark storefront header, public catalogue cards, published collection chips and a visible cart action. Product cards link to `/products/{productSlug}/`; there is no private media placeholder exposed as a file URL.
- Product detail uses a split desktop layout that stacks on mobile. It presents active public attributes, option selects, customer-input fields, current display price and a quantity control. “Add to cart” is explicit that price/availability are checked again and no stock is reserved.
- Cart and checkout use the same cards/forms as the seller workspace. The cart is browser-local and shows a clear display-estimate label. Guest checkout asks only for name, normalized WhatsApp, optional email/notes and a delivery address when physical/hybrid items require it. Digital-only checkout visibly explains that no address is required.
- Order confirmation uses a success state with a safe reference, persisted item summary and a dark “Open WhatsApp” action. Copy says the customer must press Send and that opening WhatsApp does not confirm the order; no sent/delivered/read claim appears.
- `/dashboard/orders/` uses the existing workspace toolbar patterns for search/status filters, a compact funnel of non-PII aggregate events, an order list and a sticky detail panel. Customer data is seller-only, item snapshots are labelled as historical and event history is visible. Status buttons expose only valid next transitions.
- Empty/loading/error/disabled states use the existing `workspace-empty`, `form-message`, `status`, `card` and `btn` components. Controls include labels, visible focus states, status/live regions and mobile stacking. No emoji or generated theme-specific artwork is introduced.
