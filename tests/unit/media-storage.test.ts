import { afterEach, describe, expect, it } from "vitest";
import { hasAnyR2Config, hasR2Config } from "@/lib/server/r2";
import { uploadBucket } from "@/lib/server/media-storage";

const R2_ENV = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"] as const;
const original = Object.fromEntries(R2_ENV.map((name) => [name, process.env[name]]));

function clearR2Env() {
  for (const name of R2_ENV) delete process.env[name];
}

afterEach(() => {
  clearR2Env();
  for (const name of R2_ENV) {
    if (original[name] !== undefined) process.env[name] = original[name];
  }
});

describe("Cloudflare R2 media selection", () => {
  it("keeps legacy Supabase Storage as the safe fallback when R2 is not configured", () => {
    clearR2Env();
    expect(hasAnyR2Config()).toBe(false);
    expect(hasR2Config()).toBe(false);
    expect(uploadBucket("product-media")).toBe("product-media");
  });

  it("selects the private logical R2 bucket only when every server variable exists", () => {
    clearR2Env();
    process.env.R2_ACCOUNT_ID = "account";
    process.env.R2_ACCESS_KEY_ID = "access";
    process.env.R2_SECRET_ACCESS_KEY = "secret";
    process.env.R2_BUCKET_NAME = "beevo-media";
    expect(hasR2Config()).toBe(true);
    expect(uploadBucket("digital-assets")).toBe("r2-media");
  });

  it("fails closed instead of silently mixing backends on partial configuration", () => {
    clearR2Env();
    process.env.R2_ACCOUNT_ID = "account";
    expect(hasAnyR2Config()).toBe(true);
    expect(() => uploadBucket("store-assets")).toThrow(/incomplete/i);
  });
});
