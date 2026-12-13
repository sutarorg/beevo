import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";

const url = process.env.E2E_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.E2E_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const configured = Boolean(url && key && process.env.E2E_OWNER_A_EMAIL && process.env.E2E_OWNER_A_PASSWORD && process.env.E2E_OWNER_B_EMAIL && process.env.E2E_OWNER_B_PASSWORD && process.env.E2E_PRIVATE_STORE_A_SLUG);

describe.skipIf(!configured)("Phase 2 Supabase RLS tenant isolation", () => {
  it("allows owner A to read A and blocks owner B from A", async () => {
    const ownerA = createClient(url!, key!, { auth: { persistSession: false } });
    const ownerB = createClient(url!, key!, { auth: { persistSession: false } });
    const aLogin = await ownerA.auth.signInWithPassword({ email: process.env.E2E_OWNER_A_EMAIL!, password: process.env.E2E_OWNER_A_PASSWORD! });
    const bLogin = await ownerB.auth.signInWithPassword({ email: process.env.E2E_OWNER_B_EMAIL!, password: process.env.E2E_OWNER_B_PASSWORD! });
    expect(aLogin.error).toBeNull(); expect(bLogin.error).toBeNull();
    const own = await ownerA.from("stores").select("id,owner_id").eq("slug", process.env.E2E_PRIVATE_STORE_A_SLUG!).maybeSingle();
    expect(own.error).toBeNull(); expect(own.data).not.toBeNull();
    const cross = await ownerB.from("stores").select("id,owner_id").eq("slug", process.env.E2E_PRIVATE_STORE_A_SLUG!).maybeSingle();
    expect(cross.error).toBeNull(); expect(cross.data).toBeNull();
  });

  it("does not expose a private store to anonymous public reads", async () => {
    const anonymous = createClient(url!, key!, { auth: { persistSession: false } });
    const result = await anonymous.from("stores").select("id").eq("slug", process.env.E2E_PRIVATE_STORE_A_SLUG!).maybeSingle();
    expect(result.error).toBeNull(); expect(result.data).toBeNull();
  });
});
