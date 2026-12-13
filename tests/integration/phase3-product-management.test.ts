import { describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.E2E_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.E2E_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const configured = Boolean(url && key && process.env.E2E_OWNER_A_EMAIL && process.env.E2E_OWNER_A_PASSWORD && process.env.E2E_OWNER_B_EMAIL && process.env.E2E_OWNER_B_PASSWORD && process.env.E2E_PHASE3_PRODUCT_ID && process.env.E2E_PHASE3_PRIVATE_STORE_A_SLUG && process.env.E2E_PHASE3_VARIANT_ID);

async function login(email: string, password: string) {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email, password });
  expect(result.error).toBeNull();
  return client;
}

describe.skipIf(!configured)("Phase 3 product-management Supabase verification", () => {
  let ownerA: SupabaseClient; let ownerB: SupabaseClient;
  it("keeps product reads tenant-scoped and does not leak an unpublished product publicly", async () => {
    ownerA = await login(process.env.E2E_OWNER_A_EMAIL!, process.env.E2E_OWNER_A_PASSWORD!);
    ownerB = await login(process.env.E2E_OWNER_B_EMAIL!, process.env.E2E_OWNER_B_PASSWORD!);
    const own = await ownerA.from("products").select("id,store_id,publication_status").eq("id", process.env.E2E_PHASE3_PRODUCT_ID!).maybeSingle();
    expect(own.error).toBeNull(); expect(own.data).not.toBeNull();
    const cross = await ownerB.from("products").select("id").eq("id", process.env.E2E_PHASE3_PRODUCT_ID!).maybeSingle();
    expect(cross.error).toBeNull(); expect(cross.data).toBeNull();
    const anonymous = createClient(url!, key!, { auth: { persistSession: false } });
    const publicRead = await anonymous.from("products").select("id").eq("id", process.env.E2E_PHASE3_PRODUCT_ID!).maybeSingle();
    expect(publicRead.error).toBeNull();
    if (own.data?.publication_status !== "published") expect(publicRead.data).toBeNull();
  });

  it("rejects cross-tenant private media paths", async () => {
    const upload = await ownerB.storage.from("product-media").upload(`${process.env.E2E_PHASE3_STORE_A_ID ?? "not-a-store-id"}/products/cross-tenant/attempt.png`, Buffer.from("not-an-image"), { contentType: "image/png", upsert: false });
    expect(upload.error).not.toBeNull();
  });

  it("keeps variant stock non-negative under concurrent atomic adjustments", async () => {
    const results = await Promise.all([
      ownerA.rpc("adjust_variant_inventory", { p_variant_id: process.env.E2E_PHASE3_VARIANT_ID!, p_delta: 1, p_reason: "Phase 3 concurrency fixture" }),
      ownerA.rpc("adjust_variant_inventory", { p_variant_id: process.env.E2E_PHASE3_VARIANT_ID!, p_delta: 1, p_reason: "Phase 3 concurrency fixture" }),
    ]);
    for (const result of results) expect(result.error).toBeNull();
    const variant = await ownerA.from("product_variants").select("stock").eq("id", process.env.E2E_PHASE3_VARIANT_ID!).single();
    expect(variant.error).toBeNull(); expect(variant.data?.stock).toBeGreaterThanOrEqual(0);
  });
});
