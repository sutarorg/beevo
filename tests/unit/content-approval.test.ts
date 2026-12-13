import { describe, expect, it } from "vitest";
import { TESTIMONIALS_PREVIEW } from "@/lib/content";

describe("preview marketing content", () => {
  it("keeps every testimonial explicitly marked as a preview", () => {
    expect(TESTIMONIALS_PREVIEW.length).toBeGreaterThan(0);
    expect(TESTIMONIALS_PREVIEW.every((item) => item.previewOnly === true)).toBe(true);
    expect(TESTIMONIALS_PREVIEW.every((item) => item.role.includes("Preview placeholder"))).toBe(true);
  });
});
