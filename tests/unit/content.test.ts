import { describe, it, expect } from "vitest";
import { BLOG_POSTS, TESTIMONIALS_PREVIEW } from "@/lib/content";

describe("preview content flags", () => {
  it("marks every blog post preview_only", () => {
    expect(BLOG_POSTS.length).toBeGreaterThan(0);
    for (const p of BLOG_POSTS) expect(p.previewOnly).toBe(true);
  });
  it("marks every testimonial preview_only with no verified claim", () => {
    for (const t of TESTIMONIALS_PREVIEW) {
      expect(t.previewOnly).toBe(true);
      expect(t.role.toLowerCase()).toContain("preview");
    }
  });
  it("has unique blog slugs", () => {
    const slugs = BLOG_POSTS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
