import { describe, expect, it } from "vitest";
import { InputError, normalizeIndianPhone, rupeesToPaise, slugifyStoreName, validateStoreSlug } from "@/lib/validation";

describe("Phase 2 seller validation", () => {
  it("normalizes Indian WhatsApp numbers to E.164", () => {
    expect(normalizeIndianPhone("09876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+91 98765 43210")).toBe("+919876543210");
  });
  it("rejects invalid mobile numbers", () => {
    expect(() => normalizeIndianPhone("12345")).toThrow(InputError);
  });
  it("creates safe lowercase store slugs", () => {
    expect(slugifyStoreName("Sharma & Sons Boutique")).toBe("sharma-sons-boutique");
    expect(validateStoreSlug("sharma-sons-boutique")).toBe("sharma-sons-boutique");
    expect(() => validateStoreSlug("dashboard")).toThrow(/reserved/i);
    expect(() => validateStoreSlug("Bad Slug")).toThrow(/lowercase/i);
  });
  it("converts rupees to integer paise without floating point storage", () => {
    expect(rupeesToPaise("299")).toBe(29900);
    expect(rupeesToPaise("799.50")).toBe(79950);
    expect(() => rupeesToPaise("799.999")).toThrow(InputError);
  });
});
