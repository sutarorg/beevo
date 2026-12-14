import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

const url = process.env.E2E_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.E2E_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const configured = Boolean(
  url && key &&
  process.env.E2E_ONBOARDING_OWNER_A_EMAIL && process.env.E2E_ONBOARDING_OWNER_A_PASSWORD &&
  process.env.E2E_ONBOARDING_OWNER_B_EMAIL && process.env.E2E_ONBOARDING_OWNER_B_PASSWORD,
);

async function login(email: string, password: string) {
  const client = createClient(url!, key!, { auth: { persistSession: false } });
  const result = await client.auth.signInWithPassword({ email, password });
  expect(result.error).toBeNull();
  expect(result.data.user).not.toBeNull();
  return { client, userId: result.data.user!.id };
}

describe.skipIf(!configured)("live onboarding_drafts RLS and privilege boundary", () => {
  it("allows each seller to manage only its own draft and blocks cross-seller access", async () => {
    const ownerA = await login(process.env.E2E_ONBOARDING_OWNER_A_EMAIL!, process.env.E2E_ONBOARDING_OWNER_A_PASSWORD!);
    const ownerB = await login(process.env.E2E_ONBOARDING_OWNER_B_EMAIL!, process.env.E2E_ONBOARDING_OWNER_B_PASSWORD!);
    const draft = {
      user_id: ownerA.userId,
      business_name: "RLS Fixture A",
      business_category: "Other",
      contact_person: "Seller A",
      current_step: 2,
    };

    const insert = await ownerA.client.from("onboarding_drafts").upsert(draft, { onConflict: "user_id" });
    expect(insert.error).toBeNull();
    const own = await ownerA.client.from("onboarding_drafts").select("user_id,business_name,current_step").eq("user_id", ownerA.userId).maybeSingle();
    expect(own.error).toBeNull();
    expect(own.data).toMatchObject({ user_id: ownerA.userId, business_name: "RLS Fixture A", current_step: 2 });

    const crossRead = await ownerB.client.from("onboarding_drafts").select("user_id,business_name").eq("user_id", ownerA.userId).maybeSingle();
    expect(crossRead.error).toBeNull();
    expect(crossRead.data).toBeNull();
    const crossUpdate = await ownerB.client.from("onboarding_drafts").update({ business_name: "Should not change" }).eq("user_id", ownerA.userId).select("user_id").maybeSingle();
    expect(crossUpdate.error).toBeNull();
    expect(crossUpdate.data).toBeNull();
    const stillOwn = await ownerA.client.from("onboarding_drafts").select("business_name").eq("user_id", ownerA.userId).single();
    expect(stillOwn.error).toBeNull();
    expect(stillOwn.data?.business_name).toBe("RLS Fixture A");

    const anonymous = createClient(url!, key!, { auth: { persistSession: false } });
    const anonymousRead = await anonymous.from("onboarding_drafts").select("user_id").eq("user_id", ownerA.userId);
    expect(anonymousRead.error).toBeNull();
    expect(anonymousRead.data).toEqual([]);
    const anonymousWrite = await anonymous.from("onboarding_drafts").insert({ user_id: ownerA.userId, business_name: "Anonymous" });
    expect(anonymousWrite.error).not.toBeNull();

    const cleanup = await ownerA.client.from("onboarding_drafts").delete().eq("user_id", ownerA.userId);
    expect(cleanup.error).toBeNull();
  });
});
