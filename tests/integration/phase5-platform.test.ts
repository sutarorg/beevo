import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

const url = process.env.E2E_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.E2E_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const configured = Boolean(url && key && process.env.E2E_PHASE5_OWNER_A_EMAIL && process.env.E2E_PHASE5_OWNER_A_PASSWORD && process.env.E2E_PHASE5_OWNER_B_EMAIL && process.env.E2E_PHASE5_OWNER_B_PASSWORD && process.env.E2E_PHASE5_STORE_A_ID);

async function login(email: string, password: string) {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email, password });
  expect(result.error).toBeNull();
  return client;
}

describe.skipIf(!configured)("Phase 5 live tenant/provider database fixtures", () => {
  it("keeps plans fixed and blocks the other seller from subscription/analytics rows", async () => {
    const ownerA = await login(process.env.E2E_PHASE5_OWNER_A_EMAIL!, process.env.E2E_PHASE5_OWNER_A_PASSWORD!);
    const ownerB = await login(process.env.E2E_PHASE5_OWNER_B_EMAIL!, process.env.E2E_PHASE5_OWNER_B_PASSWORD!);
    const plans = await ownerA.from("subscription_plans").select("id,months,price_paise").order("id");
    expect(plans.error).toBeNull();
    expect(plans.data).toEqual([
      { id: "annual", months: 12, price_paise: 249900 },
      { id: "monthly", months: 1, price_paise: 29900 },
      { id: "quarterly", months: 3, price_paise: 79900 },
    ]);
    const subscriptions = await ownerB.from("store_subscriptions").select("id").eq("store_id", process.env.E2E_PHASE5_STORE_A_ID!);
    expect(subscriptions.error).toBeNull();
    expect(subscriptions.data).toEqual([]);
    const analytics = await ownerB.rpc("get_store_analytics", { p_store_id: process.env.E2E_PHASE5_STORE_A_ID! });
    expect(analytics.error).toBeNull();
    expect(analytics.data).toEqual([]);
  });

  it("keeps raw payment/webhook/outbox/admin tables unavailable to the browser role", async () => {
    const ownerA = await login(process.env.E2E_PHASE5_OWNER_A_EMAIL!, process.env.E2E_PHASE5_OWNER_A_PASSWORD!);
    for (const table of ["payment_webhook_events", "email_outbox", "admin_users", "contact_submissions", "job_runs"]) {
      const result = await ownerA.from(table).select("id").limit(1);
      expect(result.error).toBeNull();
      expect(result.data).toEqual([]);
    }
  });
});
