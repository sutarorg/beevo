import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const createClient = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({ createClient }));

import { GET } from "@/app/api/onboarding/slug/route";

type SlugUser = { id: string; email: string; email_confirmed_at: string | null };
const verifiedUser: SlugUser = { id: "user-1", email: "seller@example.com", email_confirmed_at: "2026-12-13T00:00:00.000Z" };

type SetupOptions = { user?: SlugUser | null; authError?: unknown; available?: boolean; rpcError?: unknown };

function setup({ user = verifiedUser, authError = null, available = true, rpcError = null }: SetupOptions = {}) {
  const rpc = vi.fn(async () => ({ data: available, error: rpcError }));
  createClient.mockResolvedValue({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: authError }) },
    rpc,
  });
  return rpc;
}

function request(slug = "aster-store") {
  return new NextRequest(`https://beevo.test/api/onboarding/slug/?slug=${encodeURIComponent(slug)}`, { headers: { "x-request-id": "slug-test" } });
}

describe("GET /api/onboarding/slug/", () => {
  beforeEach(() => createClient.mockReset());

  it.each([[true, true], [false, false]])("returns the secure availability result", async (available, expected) => {
    const rpc = setup({ available });
    const response = await GET(request());
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ slug: "aster-store", available: expected });
    expect(rpc).toHaveBeenCalledWith("is_store_slug_available", { candidate: "aster-store" });
  });

  it("rejects invalid and reserved slugs before the RPC", async () => {
    const rpc = setup();
    const response = await GET(request("dashboard"));
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload).toMatchObject({ error: { code: "validation_error", field: "slug" } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated and unverified sellers", async () => {
    setup({ user: null });
    const unauthenticated = await GET(request());
    setup({ user: { ...verifiedUser, email_confirmed_at: null } });
    const unverified = await GET(request());

    expect(unauthenticated.status).toBe(401);
    expect(unverified.status).toBe(403);
  });

  it("returns a safe request-correlated error when the availability RPC is unavailable", async () => {
    setup({ rpcError: { code: "42883", message: "function does not exist" } });
    const response = await GET(request());
    const payload = await response.json();

    expect(response.status).toBe(500);
    expect(response.headers.get("x-request-id")).toBe("slug-test");
    expect(payload).toMatchObject({ error: { code: "slug_check_failed", request_id: "slug-test" } });
    expect(JSON.stringify(payload)).not.toContain("function does not exist");
  });
});
