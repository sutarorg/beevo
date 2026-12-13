import { describe, it, expect } from "vitest";
import { formatINR, paiseToRupees } from "@/lib/format";
import { PLANS } from "@/lib/site";

describe("formatINR", () => {
  it("formats integer paise as INR", () => {
    expect(formatINR(29900)).toBe("₹299");
    expect(formatINR(79900)).toBe("₹799");
    expect(formatINR(249900)).toBe("₹2,499");
  });
  it("rejects non-integer paise", () => {
    expect(() => formatINR(299.5)).toThrow();
  });
  it("converts paise to rupees", () => {
    expect(paiseToRupees(29900)).toBe(299);
  });
});

describe("subscription plans (fixed business rules)", () => {
  it("has exactly the three fixed plans in integer paise", () => {
    expect(PLANS.map((p) => p.pricePaise)).toEqual([29900, 79900, 249900]);
    expect(PLANS.map((p) => p.months)).toEqual([1, 3, 12]);
    for (const p of PLANS) expect(Number.isInteger(p.pricePaise)).toBe(true);
  });
});
