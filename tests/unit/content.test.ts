import { describe, it, expect } from "vitest";
import { TESTIMONIALS, TESTIMONIALS_PREVIEW } from "@/lib/content";
import { ARTICLES } from "@/lib/articles";

describe("blog articles", () => {
  it("has 10 long-form articles with structured blocks", () => {
    expect(ARTICLES.length).toBe(10);
    for (const p of ARTICLES) {
      expect(p.title.length).toBeGreaterThan(20);
      expect(p.blocks.length).toBeGreaterThan(5);
      expect(p.faq.length).toBeGreaterThan(0);
      expect(p.keywords.length).toBeGreaterThan(0);
    }
  });
  it("has unique slugs", () => {
    const slugs = ARTICLES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
  it("marks every testimonial preview_only with no verified claim", () => {
    for (const t of TESTIMONIALS_PREVIEW) {
      expect(t.previewOnly).toBe(true);
      expect(t.role.toLowerCase()).toContain("preview");
    }
  });
  it("contains the four supplied seller stories with square portrait assets", () => {
    expect(TESTIMONIALS.map((item) => item.name)).toEqual(["Priya Sharma", "Ananya Patel", "Rahul Verma", "Sneha Iyer"]);
    expect(TESTIMONIALS.every((item) => item.image.startsWith("/images/testimonials/") && item.image.endsWith(".png"))).toBe(true);
    expect(TESTIMONIALS.every((item) => item.previewOnly === true)).toBe(true);
  });
});
