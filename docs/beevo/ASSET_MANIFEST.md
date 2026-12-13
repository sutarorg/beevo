# BEEVO — Asset manifest and delivery audit

**Audit date:** 2026-12-13 UTC
**Repository scope:** `public/images/*`, image references in `app/`, `components/` and `lib/articles.ts`, and the runtime product-media/digital-assets paths.

## Executive result

- The repository contains 12 static JPEGs. `identify` reports **1376×768**, sRGB, no embedded profile/EXIF metadata, and JPEG quality 85 for each file. The aspect ratio is about **1.792:1**.
- The files are used by `next/image` on marketing, use-case, blog and illustrative product-story surfaces. Next image optimization is configured for AVIF/WebP; a browser capture was not available in this sandbox, so generated responsive byte sizes and format negotiation were not measured.
- The repository history/previous asset notes describe the files as AI-generated. There is no generation prompt, provenance record or licence receipt in the checkout, so that provenance is recorded as **declared, not independently verifiable here**.
- Product uploads are a separate runtime system: private Supabase Storage buckets, byte-signature validation, dimension/size metadata and short-lived seller signed URLs. They are not committed to `public/images` and are not exposed on public storefront pages in the current V1 implementation.
- The public product cards/details currently use an inline package icon rather than seller-uploaded product photography. This is a truthful privacy boundary but a product UX/content gap: a post-launch public-image strategy needs separate review and signed delivery design.

## Static asset inventory

| File | Byte size | Dimensions / format | Current uses and crop | Alt text status / notes |
|---|---:|---|---|---|
| `hero-seller.jpg` | 246,079 | 1376×768 JPEG | Home/about/small-business hero and collage; CSS crops to roughly 4:3.1 or 16:10 | Meaningful alt text on primary uses; decorative collage duplicates use `alt=""` |
| `catalogue.jpg` | 188,484 | 1376×768 JPEG | Home/story collage, illustrative storefront cards; crops to 4:3.1 and 160×115 | Meaningful primary alt; decorative mockups use empty alt |
| `clothes.jpg` | 239,776 | 1376×768 JPEG | Clothes use case, use-case card, illustrative product card; crops to 4:3.1/16:9/160×115 | Meaningful page/card alt; decorative mockup uses empty alt |
| `jewellery.jpg` | 224,843 | 1376×768 JPEG | Jewellery use case, collage and illustrative product card | Meaningful page/card alt; decorative mockup uses empty alt |
| `digital.jpg` | 171,858 | 1376×768 JPEG | Digital-products use case | Meaningful page alt |
| `blog-whatsapp.jpg` | 167,834 | 1376×768 JPEG | Blog/use-case cards and WhatsApp articles | Article-specific alt text is present in `lib/articles.ts` |
| `blog-instagram.jpg` | 247,947 | 1376×768 JPEG | Instagram use case and article | Article/use-case alt text is present |
| `story-orders.jpg` | 268,066 | 1376×768 JPEG | Reserved story asset; no current code reference found | Unused in the current route graph; retain only if the next story section needs it, otherwise remove in a dedicated asset-cleanup change |
| `compare-phones.jpg` | 126,502 | 1376×768 JPEG | Three comparison articles | Article-specific alt text is present |
| `sellers-market.jpg` | 323,128 | 1376×768 JPEG | Seller/market comparison articles | Article-specific alt text is present |
| `store-setup.jpg` | 233,344 | 1376×768 JPEG | Store setup article | Article-specific alt text is present |
| `alternatives.jpg` | 218,323 | 1376×768 JPEG | Alternatives article | Article-specific alt text is present |

All 12 assets are below 350 KB in their committed JPEG form. The heaviest is `sellers-market.jpg` at 323,128 bytes; the smallest is `compare-phones.jpg` at 126,502 bytes.

## Reference and product-image review

The supplied reference is `/tmp/arena-coding-uploads/1e5ad2daf856683b06eb77144e4c3b35.webp`, reported as **1024×5410 WEBP**: a long landing-page capture for a video/communication product with its own logo, photography, feature cards and dark-green/lime visual language. BEEVO deliberately translates the visual language into its own seller/store product rather than copying the reference's brand, claims or imagery. BEEVO's `BrowserMock` panels are HTML illustrations, not screenshots of a deployed product.

No static BEEVO asset contains readable product UI text or a third-party logo. No reference image is copied into `public/images`. Because the browser executable is missing, no rendered crop review or pixel/image diff was produced in this environment; see `FINAL_QA_REPORT.md` for the exact blocked result.

## Runtime media controls

| Surface | Storage / delivery | Validation | Current public exposure |
|---|---|---|---|
| Seller logo | Private `store-assets` bucket | JPG/PNG/WebP bytes, ≤2 MB, random store-scoped path | Not public; seller endpoint returns storage path only |
| Product images | Private `product-media` bucket | JPG/PNG/WebP byte signature, non-zero and ≤6 MB, width/height captured, max 20/product | Seller API receives 1-hour signed URLs; public catalogue intentionally omits them |
| Digital assets | Private `digital-assets` bucket | PDF/ZIP/PNG/JPEG/WebP/text byte sniffing, non-zero and ≤50 MB | Seller-only signed URLs; manual fulfilment through WhatsApp; no public policy |
| Marketing images | Git-tracked `public/images` | Build-time/static files; `next/image` references | Public static content with descriptive alt text where informative |

Replacement/deletion paths remove database metadata first or roll back uploads on failure; asynchronous cleanup is represented by `storage_cleanup_queue` for paths that cannot be removed immediately. Live Storage policies, signed URL expiry and orphan cleanup remain unverified until an isolated Supabase project is enabled.

## Responsive delivery and crop audit

- `next.config.ts` requests AVIF and WebP output from `next/image`.
- Marketing components specify intrinsic dimensions and use `object-fit: cover` where the source ratio is adapted to hero/article cards. This avoids layout shifts but intentionally crops the 1376×768 source.
- The current code does not provide `<picture>` art direction or alternate focal-point crops. Review faces/product details at 360, 768, 1024 and 1440 CSS-pixel widths before production.
- Runtime seller uploads store dimensions but do not currently create thumbnail derivatives. Any future public delivery should add responsive derivatives or a trusted image transformation layer rather than sending original uploads to every viewport.
- No Core Web Vitals, network transfer, LCP, cache-hit or responsive format negotiation measurement was possible without a browser/preview deployment.

## Maintenance rules

1. Keep filename, purpose, dimensions, bytes, source/provenance and alt text in this manifest whenever an asset changes.
2. Do not use generated marketing imagery as if it were a real seller, customer, product screenshot or review evidence.
3. For a real seller/product image, record consent/licence and use the runtime private-media path; never commit customer data or private uploads.
4. Re-run `identify -format '%f %wx%h %m %b' public/images/*`, `npm run build`, and the responsive visual review after asset changes.
