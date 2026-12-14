# BEEVO — Content approval and testimonial replacement

## Current state

The home page uses `TESTIMONIALS` from `lib/content.ts` for the four seller-story entries supplied for this release. The entries remain marked `previewOnly: true` in the content source for approval tracking, but the carousel does not display a preview badge. The accompanying square profile portraits are AI-generated illustrative images, not photographs of verified customers. The page does not emit review/rating structured data or customer-count claims. The visual quote block has no star rating. The legacy `TESTIMONIALS_PREVIEW` fixture remains only for regression coverage.

The product-story browser panels in `components/Sections.tsx` are illustrative HTML UI previews. They are labelled as illustrative and are not customer screenshots, live store data, or evidence of product usage.

## Replacement process before production

1. **Collect consent and source evidence.** Obtain written permission from the seller to publish their name, role/business, quote, logo/photo and the usage context. Retain the original interview or written approval in the private content record; never put that private record in Git.
2. **Verify the claim.** Confirm that the wording describes a real BEEVO capability and does not imply a payment, shipping, delivery, customer-count, rating or outcome that cannot be evidenced. Remove unsupported superlatives and “verified” language unless the evidence and approval support it.
3. **Approve the exact copy.** A BEEVO reviewer and the named seller approve the final text, attribution and image crop. Record approver, date, source, consent scope and a retraction contact outside the repository.
4. **Replace, do not mix.** Update the content source with approved content and set `previewOnly: false` only for that approved entry. Delete the preview placeholder from the rendered set; do not leave sample names, sample quotes or placeholder avatars in the production set.
5. **Update accessibility and metadata.** Add truthful alt text, keep the attribution identifiable, and do not add `Review`/`AggregateRating` structured data unless a separate reviewed implementation has real, permitted review data.
6. **Test the release.** Run the content unit test, source scans for `Sample`, `Preview placeholder`, `previewOnly` and unsupported claims, build the site, and perform a visual/accessibility review at narrow, mobile, tablet and desktop widths.
7. **Maintain and remove.** Reconfirm permission when the page or image is materially changed. On withdrawal, remove the entry and asset in the same release and retain only the private approval record required by the organisation's retention policy.

Until this process is complete, preview content is not customer evidence and must not be described as a real testimonial, rating, review or verified identity.
