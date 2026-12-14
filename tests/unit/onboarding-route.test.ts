import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const createClient = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({ createClient }));

import { GET } from "@/app/api/onboarding/route";

function singleResult<T>(data: T, error: unknown = null) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    maybeSingle: vi.fn(async () => ({ data, error })),
  };
  return builder;
}

describe("GET /api/onboarding/", () => {
  beforeEach(() => createClient.mockReset());

  it("loads the authenticated user's draft while using a stable store existence check", async () => {
    const draft = {
      business_name: "Aster Studio",
      store_name: "Aster Studio Store",
      current_step: 3,
    };
    const draftQuery = singleResult(draft);
    const storeQuery = singleResult(null);
    const from = vi.fn((table: string) => table === "onboarding_drafts" ? draftQuery : storeQuery);
    createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1", email: "seller@example.com", email_confirmed_at: "2026-12-13T00:00:00.000Z" } }, error: null }) },
      from,
    });

    const response = await GET(new NextRequest("https://beevo.test/api/onboarding/", { headers: { "x-request-id": "onboarding-read-test" } }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      user: { email: "seller@example.com" },
      draft,
      store: null,
    });
    expect(draftQuery.select).toHaveBeenCalledWith("*");
    expect(draftQuery.limit).toHaveBeenCalledWith(1);
    expect(storeQuery.select).toHaveBeenCalledWith("id");
    expect(storeQuery.limit).toHaveBeenCalledWith(1);
  });

  it("still returns saved progress when the nonessential store lookup fails", async () => {
    const providerMessage = "column stores.optional_column does not exist";
    const draft = { business_name: "Aster Studio", store_name: "Aster Studio Store", current_step: 3 };
    const draftQuery = singleResult(draft);
    const storeQuery = singleResult(null, new Error(providerMessage));
    createClient.mockResolvedValue({
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-1", email: "seller@example.com", email_confirmed_at: "2026-12-13T00:00:00.000Z" } }, error: null }) },
      from: vi.fn((table: string) => table === "onboarding_drafts" ? draftQuery : storeQuery),
    });

    const response = await GET(new NextRequest("https://beevo.test/api/onboarding/"));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ draft, store: null });
    expect(JSON.stringify(payload)).not.toContain(providerMessage);
  });
});
