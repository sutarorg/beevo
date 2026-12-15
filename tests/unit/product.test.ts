import { describe, expect, it } from "vitest";
import { detectDigitalAsset } from "@/lib/digital-media";
import { detectImage } from "@/lib/media";
import { MAX_PRODUCT_PRICE_PAISE, MAX_VARIANTS } from "@/lib/products";
import { validateCtaAction, validateMaxVariants, validateOptions, validatePricePaise, validateProductSlug, validateSizeChart, validateStock, validateStorefrontTemplate } from "@/lib/product-validation";
import { InputError } from "@/lib/validation";

describe("Phase 3 product validation", () => {
  it("accepts the three product types at the API boundary through option-independent validation", () => {
    expect(validateOptions([])).toEqual([]);
    expect(validateProductSlug("hand-made-soap")).toBe("hand-made-soap");
  });
  it("rejects invalid slugs, prices and stock", () => {
    expect(() => validateProductSlug("Bad Slug")).toThrow(InputError);
    expect(() => validatePricePaise(MAX_PRODUCT_PRICE_PAISE + 1)).toThrow(InputError);
    expect(() => validateStock(-1)).toThrow(InputError);
    expect(() => validateStock(1_000_000_001)).toThrow(InputError);
    expect(() => validateStock(1.5)).toThrow(InputError);
  });
  it("rejects duplicate option names/values and bounds Cartesian combinations", () => {
    expect(() => validateOptions([{ name: "Finish", values: ["Matte", "matte"] }])).toThrow(/unique/i);
    expect(() => validateOptions([{ name: "Finish", values: ["Matte"] }, { name: "finish", values: ["Glossy"] }])).toThrow(/unique/i);
    expect(() => validateMaxVariants([{ name: "A", values: Array.from({ length: MAX_VARIANTS + 1 }, (_, index) => String(index)) }])).toThrow(/variants/i);
  });
  it("keeps Product Studio presentation data bounded and allowlisted", () => {
    expect(validateStorefrontTemplate(undefined)).toBe("standard");
    expect(validateCtaAction("whatsapp")).toBe("whatsapp");
    expect(validateSizeChart([{ label: "S", measurements: { Chest: "36 in" } }])).toEqual([{ label: "S", measurements: { Chest: "36 in" } }]);
    expect(() => validateStorefrontTemplate("custom-html")).toThrow(InputError);
    expect(() => validateCtaAction("javascript")).toThrow(InputError);
    expect(() => validateSizeChart([{ label: "S", measurements: { "<script>": "bad" } }])).toThrow(InputError);
  });
});

describe("Phase 3 media sniffing", () => {
  it("accepts image signatures instead of trusting a MIME declaration", () => {
    const png = Buffer.alloc(24); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(png); png.writeUInt32BE(1200, 16); png.writeUInt32BE(800, 20);
    expect(detectImage(png, png.length)).toMatchObject({ mimeType: "image/png", width: 1200, height: 800 });
    expect(() => detectImage(Buffer.from("not an image"), 12)).toThrow(/valid/i);
  });
  it("accepts signed digital formats, including video, and rejects extension-only binaries", () => {
    expect(detectDigitalAsset(Buffer.from("%PDF-1.7\n"), 9)).toMatchObject({ mimeType: "application/pdf", isVideo: false });
    expect(detectDigitalAsset(Buffer.from("hello, beevo\n"), 13)).toMatchObject({ mimeType: "text/plain", isVideo: false });
    const mp4Header = Buffer.alloc(16); mp4Header.writeUInt32BE(16, 0); mp4Header.write("ftyp", 4); mp4Header.write("isom", 8);
    expect(detectDigitalAsset(mp4Header, mp4Header.length)).toMatchObject({ mimeType: "video/mp4", extension: "mp4", isVideo: true });
    expect(() => detectDigitalAsset(Buffer.from([0, 1, 2, 3]), 4)).toThrow(/supported/i);
  });
});
