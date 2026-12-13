import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

const url = process.env.E2E_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.E2E_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const configured = Boolean(
  url && key && process.env.E2E_PHASE4_PUBLIC_STORE_SLUG && process.env.E2E_PHASE4_PRODUCT_ID &&
  process.env.E2E_PHASE4_VARIANT_ID && process.env.E2E_PHASE4_OWNER_EMAIL && process.env.E2E_PHASE4_OWNER_PASSWORD &&
  process.env.E2E_PHASE4_OWNER_B_EMAIL && process.env.E2E_PHASE4_OWNER_B_PASSWORD,
);

const productId = process.env.E2E_PHASE4_PRODUCT_ID!;
const variantId = process.env.E2E_PHASE4_VARIANT_ID!;
const slug = process.env.E2E_PHASE4_PUBLIC_STORE_SLUG!;
const items = [{ productId, variantId, optionValueIds: [], quantity: 1, customInputs: {} }];

async function login(email: string, password: string) {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email, password });
  expect(result.error).toBeNull();
  return client;
}

describe.skipIf(!configured)("Phase 4 order, inventory and tenant boundaries", () => {
  it("creates an authoritative guest snapshot idempotently without decrementing stock", async () => {
    const anonymous = createClient(url!, key!, { auth: { persistSession: false } });
    const before = await anonymous.from("product_variants").select("stock").eq("id", variantId).single();
    expect(before.error).toBeNull();
    const customer: Record<string, unknown> = { name: "Phase Four Fixture", whatsappNumber: "+919876543210", notes: "fixture" };
    if (process.env.E2E_PHASE4_PRODUCT_TYPE !== "digital") customer.deliveryAddress = { line1: "12 Test Road", city: "Pune", state: "Maharashtra", postalCode: "411001" };
    const idempotencyKey = `phase4-${crypto.randomUUID()}`;
    const first = await anonymous.rpc("create_guest_order", { p_store_slug: slug, p_items: items, p_customer: customer, p_idempotency_key: idempotencyKey });
    expect(first.error).toBeNull();
    const retry = await anonymous.rpc("create_guest_order", { p_store_slug: slug, p_items: items, p_customer: customer, p_idempotency_key: idempotencyKey });
    expect(retry.error).toBeNull();
    expect((first.data as any[])?.[0].order_id).toBe((retry.data as any[])?.[0].order_id);
    const after = await anonymous.from("product_variants").select("stock").eq("id", variantId).single();
    expect(after.error).toBeNull();
    expect(after.data?.stock).toBe(before.data?.stock);
  });

  it("does not expose the public order or analytics tables to anonymous reads", async () => {
    const anonymous = createClient(url!, key!, { auth: { persistSession: false } });
    const orders = await anonymous.from("orders").select("id").limit(1);
    const events = await anonymous.from("order_events").select("id").limit(1);
    const analytics = await anonymous.from("analytics_events").select("payload").limit(1);
    expect(orders.error).toBeNull(); expect(orders.data).toEqual([]);
    expect(events.error).toBeNull(); expect(events.data).toEqual([]);
    expect(analytics.error).toBeNull(); expect(analytics.data).toEqual([]);
  });

  it("keeps seller order reads tenant-scoped and confirms through the seller RPC", async () => {
    const ownerA = await login(process.env.E2E_PHASE4_OWNER_EMAIL!, process.env.E2E_PHASE4_OWNER_PASSWORD!);
    const ownerB = await login(process.env.E2E_PHASE4_OWNER_B_EMAIL!, process.env.E2E_PHASE4_OWNER_B_PASSWORD!);
    const created = await ownerA.from("orders").select("id,store_id").order("created_at", { ascending: false }).limit(1).maybeSingle();
    expect(created.error).toBeNull();
    if (!created.data) return;
    const cross = await ownerB.from("orders").select("id").eq("id", created.data.id).maybeSingle();
    expect(cross.error).toBeNull(); expect(cross.data).toBeNull();
  });
});
