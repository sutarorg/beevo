import { describe, expect, it } from "vitest";
import { isOptionalPhase10ReadError } from "@/app/api/admin/overview/route";
import { isAdminConfigurationError } from "@/lib/server/admin";

describe("admin overview optional commerce ledger", () => {
  it.each([
    "PGRST205",
    "pgrst205",
    "42P01",
    "42703",
    "42501",
  ])("does not block the protected overview when the optional ledger is unavailable (%s)", (code) => {
    expect(isOptionalPhase10ReadError({
      code,
      message: "Could not read public.seller_payment_records: seller_payment_records is unavailable",
    })).toBe(true);
  });

  it("does not hide unrelated admin overview failures", () => {
    expect(isOptionalPhase10ReadError({ code: "PGRST205", message: "Could not find public.profiles" })).toBe(false);
    expect(isOptionalPhase10ReadError({ code: "XX000", message: "seller_payment_records database timeout" })).toBe(false);
    expect(isOptionalPhase10ReadError(null)).toBe(false);
  });

  it("classifies a missing server-role grant as deployment configuration", () => {
    expect(isAdminConfigurationError({ code: "42501", message: "permission denied for table profiles" })).toBe(true);
  });
});
