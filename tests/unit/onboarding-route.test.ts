import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const createClient = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({ createClient }));

import { GET, POST } from "@/app/api/onboarding/route";

type AuthenticatedUser = { id: string; email: string; email_confirmed_at: string | null };

const user: AuthenticatedUser = {
  id: "user-1",
  email: "seller@example.com",
  email_confirmed_at: "2026-12-13T00:00:00.000Z",
};
const validDraft = {
  user_id: user.id,
  business_name: "Aster Studio",
  business_category: "Handmade & crafts",
  contact_person: "Asha Rao",
  store_name: "Aster Store",
  slug: "aster-store",
  store_description: "Handmade goods",
  whatsapp_number: "+919876543210",
  business_contact_email: "contact@aster.example",
  business_contact_phone: "+919876543210",
  product_type: "physical",
  product_name: "Aster Candle",
  product_description: "A handmade candle",
  product_price_paise: 79900,
  selected_plan_id: "quarterly",
  current_step: 5,
};

function queryResult<T>(data: T, error: unknown = null, writeError: unknown = null, deleteError: unknown = null) {
  const result = { data, error };
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    update: vi.fn(() => builder),
    delete: vi.fn(() => builder),
    maybeSingle: vi.fn(async () => result),
    upsert: vi.fn(async () => ({ data: null, error: writeError })),
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve({ data: null, error: deleteError }).then(resolve, reject),
  };
  return builder;
}

function setupClient(options: {
  draft?: unknown;
  draftError?: unknown;
  draftWriteError?: unknown;
  draftDeleteError?: unknown;
  store?: unknown;
  storeError?: unknown;
  profile?: unknown;
  profileError?: unknown;
  rpcData?: unknown;
  rpcError?: unknown;
  authenticatedUser?: typeof user | null;
  authError?: unknown;
} = {}) {
  const draftQuery = queryResult(options.draft ?? null, options.draftError, options.draftWriteError, options.draftDeleteError);
  const storeQuery = queryResult(options.store ?? null, options.storeError);
  const profileQuery = queryResult(options.profile ?? { id: user.id }, options.profileError);
  const queries = new Map([
    ["onboarding_drafts", draftQuery],
    ["stores", storeQuery],
    ["profiles", profileQuery],
  ]);
  const from = vi.fn((table: string) => queries.get(table) ?? queryResult(null));
  const rpc = vi.fn(async () => ({ data: options.rpcData ?? null, error: options.rpcError ?? null }));
  createClient.mockResolvedValue({
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: options.authenticatedUser === undefined ? user : options.authenticatedUser },
        error: options.authError ?? null,
      }),
    },
    from,
    rpc,
  });
  return { draftQuery, storeQuery, profileQuery, from, rpc };
}

function getRequest(headers: Record<string, string> = {}) {
  return new NextRequest("https://beevo.test/api/onboarding/", { headers });
}

function postRequest(body: unknown, requestId = "onboarding-post-test") {
  return new NextRequest("https://beevo.test/api/onboarding/", {
    method: "POST",
    headers: {
      origin: "https://beevo.test",
      "content-type": "application/json",
      "x-request-id": requestId,
    },
    body: JSON.stringify(body),
  });
}

const completeBody = {
  action: "complete",
  currentStep: 5,
  businessName: "Aster Studio",
  businessCategory: "Handmade & crafts",
  contactPerson: "Asha Rao",
  storeName: "Aster Store",
  slug: "aster-store",
  storeDescription: "Handmade goods",
  whatsappNumber: "9876543210",
  contactEmail: "contact@aster.example",
  contactPhone: "9876543210",
  firstProduct: null,
  selectedPlanId: "quarterly",
};

async function json(response: Response) {
  return response.json() as Promise<Record<string, unknown>>;
}

describe("GET /api/onboarding/", () => {
  beforeEach(() => createClient.mockReset());

  it("returns a valid empty draft for a new verified seller", async () => {
    setupClient();
    const response = await GET(getRequest({ "x-request-id": "onboarding-empty-test" }));
    const payload = await json(response);

    expect(response.status).toBe(200);
    expect(response.headers.get("x-request-id")).toBe("onboarding-empty-test");
    expect(payload).toMatchObject({ user: { email: user.email }, draft: null, store: null });
  });

  it("loads only the authenticated seller's existing draft", async () => {
    const { draftQuery } = setupClient({ draft: validDraft });
    const response = await GET(getRequest());
    const payload = await json(response);

    expect(response.status).toBe(200);
    expect(payload.draft).toMatchObject({ business_name: validDraft.business_name, store_name: validDraft.store_name, current_step: 5 });
    expect(payload.draft).not.toHaveProperty("user_id");
    expect(draftQuery.eq).toHaveBeenCalledWith("user_id", user.id);
    expect(draftQuery.select).toHaveBeenCalledWith(expect.stringContaining("business_name"));
  });

  it("rejects an unauthenticated request", async () => {
    setupClient({ authenticatedUser: null });
    const response = await GET(getRequest({ "x-request-id": "unauthenticated-onboarding" }));
    const payload = await json(response);

    expect(response.status).toBe(401);
    expect(payload).toMatchObject({ error: { code: "unauthenticated", request_id: "unauthenticated-onboarding" } });
  });

  it("rejects a signed-in but unverified seller", async () => {
    setupClient({ authenticatedUser: { ...user, email_confirmed_at: null } });
    const response = await GET(getRequest({ "x-request-id": "unverified-onboarding" }));
    const payload = await json(response);

    expect(response.status).toBe(403);
    expect(payload).toMatchObject({ error: { code: "email_not_verified", request_id: "unverified-onboarding" } });
  });

  it.each([
    ["missing table", { code: "42P01", message: "relation public.onboarding_drafts does not exist" }],
    ["missing table privileges", { code: "42501", message: "permission denied for table onboarding_drafts" }],
  ])("returns a safe request-scoped error for %s", async (_label, draftError) => {
    setupClient({ draftError });
    const response = await GET(getRequest({ "x-request-id": "draft-read-failure" }));
    const payload = await json(response);

    expect(response.status).toBe(500);
    expect(response.headers.get("x-request-id")).toBe("draft-read-failure");
    expect(payload).toMatchObject({ error: { code: "onboarding_read_failed", request_id: "draft-read-failure" } });
    expect(JSON.stringify(payload)).not.toContain("permission denied");
  });

  it("preserves a valid draft when the nonessential store lookup fails", async () => {
    const providerMessage = "column stores.optional_column does not exist";
    setupClient({ draft: validDraft, storeError: { code: "42703", message: providerMessage } });
    const response = await GET(getRequest());
    const payload = await json(response);

    expect(response.status).toBe(200);
    expect(payload.draft).toMatchObject({ business_name: validDraft.business_name, current_step: 5 });
    expect(payload.store).toBeNull();
    expect(JSON.stringify(payload)).not.toContain(providerMessage);
  });

  it("does not turn a malformed or cross-seller draft response into an empty draft", async () => {
    setupClient({ draft: { ...validDraft, user_id: "user-2" } });
    const response = await GET(getRequest({ "x-request-id": "malformed-draft" }));
    const payload = await json(response);

    expect(response.status).toBe(500);
    expect(payload).toMatchObject({ error: { code: "onboarding_read_failed", request_id: "malformed-draft" } });
  });
});

describe("POST /api/onboarding/ draft action", () => {
  beforeEach(() => createClient.mockReset());

  it("saves step 1 and returns only after persistence succeeds", async () => {
    const { draftQuery } = setupClient();
    const response = await POST(postRequest({ action: "draft", currentStep: 2, businessName: "Aster Studio", businessCategory: "Handmade & crafts", contactPerson: "Asha Rao" }));
    const payload = await json(response);

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ ok: true, saved: true, currentStep: 2 });
    expect(draftQuery.upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: user.id, business_name: "Aster Studio", current_step: 2 }), { onConflict: "user_id" });
  });

  it("saves each later step while preserving earlier fields", async () => {
    const { draftQuery } = setupClient({ draft: { ...validDraft, current_step: 2, store_name: null, slug: null, whatsapp_number: null, product_name: null, product_price_paise: null } });
    const response = await POST(postRequest({ action: "draft", currentStep: 3, storeName: "Aster Store", slug: "aster-store", storeDescription: "Updated" }));

    expect(response.status).toBe(200);
    expect(draftQuery.upsert).toHaveBeenCalledWith(expect.objectContaining({
      business_name: validDraft.business_name,
      contact_person: validDraft.contact_person,
      store_name: "Aster Store",
      slug: "aster-store",
      current_step: 3,
    }), { onConflict: "user_id" });
  });

  it("saves contact, product and plan progress, including a skipped product", async () => {
    const { draftQuery } = setupClient({ draft: { ...validDraft, product_name: null, product_description: null, product_price_paise: null, product_type: null, current_step: 4 } });
    const response = await POST(postRequest({ action: "draft", currentStep: 5, whatsappNumber: "9876543210", firstProduct: null, selectedPlanId: "annual" }));

    expect(response.status).toBe(200);
    expect(draftQuery.upsert).toHaveBeenCalledWith(expect.objectContaining({
      whatsapp_number: "+919876543210",
      product_name: null,
      product_price_paise: null,
      selected_plan_id: "annual",
      current_step: 5,
    }), { onConflict: "user_id" });
  });

  it("persists a valid physical, digital or hybrid first product with its price", async () => {
    const { draftQuery } = setupClient({ draft: { ...validDraft, product_name: null, product_description: null, product_price_paise: null, product_type: null, current_step: 4 } });
    const response = await POST(postRequest({ action: "draft", currentStep: 5, firstProduct: { product_type: "hybrid", name: "Course", description: "Video course", price: "799" } }));

    expect(response.status).toBe(200);
    expect(draftQuery.upsert).toHaveBeenCalledWith(expect.objectContaining({ product_type: "hybrid", product_name: "Course", product_price_paise: 79900 }), { onConflict: "user_id" });
  });

  it("deliberately clears optional fields without clearing unrelated saved progress", async () => {
    const { draftQuery } = setupClient({ draft: validDraft });
    const response = await POST(postRequest({ action: "draft", currentStep: 5, storeDescription: "", contactEmail: "", contactPhone: "", firstProduct: null }));

    expect(response.status).toBe(200);
    expect(draftQuery.upsert).toHaveBeenCalledWith(expect.objectContaining({
      business_name: validDraft.business_name,
      store_name: validDraft.store_name,
      store_description: null,
      business_contact_email: null,
      business_contact_phone: null,
      product_name: null,
      product_price_paise: null,
    }), { onConflict: "user_id" });
  });

  it("rejects invalid steps and malformed values", async () => {
    setupClient();
    const invalidStep = await POST(postRequest({ action: "draft", currentStep: 6 }));
    const malformed = await POST(postRequest({ action: "draft", currentStep: 2, businessName: { bad: true }, businessCategory: "Other", contactPerson: "Asha Rao" }));

    expect(invalidStep.status).toBe(400);
    expect(malformed.status).toBe(400);
  });

  it("does not claim success when the draft write fails", async () => {
    setupClient({ draftWriteError: { code: "42501", message: "permission denied for table onboarding_drafts" } });
    const response = await POST(postRequest({ action: "draft", currentStep: 2, businessName: "Aster Studio", businessCategory: "Other", contactPerson: "Asha Rao" }));
    const payload = await json(response);

    expect(response.status).toBe(500);
    expect(payload).toMatchObject({ error: { code: "onboarding_save_failed" } });
  });

  it("rejects unauthenticated and unverified mutations before writing", async () => {
    setupClient({ authenticatedUser: null });
    const unauthenticated = await POST(postRequest({ action: "draft", currentStep: 2 }));
    setupClient({ authenticatedUser: { ...user, email_confirmed_at: null } });
    const unverified = await POST(postRequest({ action: "draft", currentStep: 2 }));

    expect(unauthenticated.status).toBe(401);
    expect(unverified.status).toBe(403);
  });
});

describe("POST /api/onboarding/ complete action", () => {
  beforeEach(() => createClient.mockReset());

  it("creates a store from the complete submitted form and redirects only after success", async () => {
    const { draftQuery, rpc } = setupClient({ rpcData: [{ store_id: "store-1", store_slug: "aster-store", lifecycle_status: "unpublished" }] });
    const response = await POST(postRequest(completeBody));
    const payload = await json(response);

    expect(response.status).toBe(201);
    expect(payload).toMatchObject({ ok: true, redirect: "/dashboard/", store: { store_id: "store-1" } });
    expect(rpc).toHaveBeenCalledWith("create_store_for_current_user", expect.objectContaining({ p_slug: "aster-store", p_selected_plan_id: "quarterly", p_first_product: null }));
    expect(draftQuery.delete).toHaveBeenCalled();
  });

  it("completes with saved draft values plus the current plan selection", async () => {
    const { rpc } = setupClient({ draft: validDraft, rpcData: [{ store_id: "store-1", store_slug: "aster-store", lifecycle_status: "unpublished" }] });
    const response = await POST(postRequest({ action: "complete", currentStep: 5, selectedPlanId: "annual" }));

    expect(response.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("create_store_for_current_user", expect.objectContaining({ p_business_name: validDraft.business_name, p_selected_plan_id: "annual", p_first_product: expect.objectContaining({ price_paise: 79900 }) }));
  });

  it.each([
    ["invalid mobile", { ...completeBody, whatsappNumber: "123" }, "validation_error"],
    ["invalid slug", { ...completeBody, slug: "Onboarding" }, "validation_error"],
    ["missing required business field", { ...completeBody, businessName: "" }, "validation_error"],
    ["invalid plan", { ...completeBody, selectedPlanId: "free" }, "validation_error"],
    ["product without price", { ...completeBody, firstProduct: { product_type: "physical", name: "Candle", description: "" } }, "validation_error"],
  ])("rejects %s without creating a store", async (_label, body, code) => {
    const { rpc } = setupClient();
    const response = await POST(postRequest(body));
    const payload = await json(response);

    expect(response.status).toBe(400);
    expect(payload).toMatchObject({ error: { code } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns a safe profile-update failure and does not invoke store creation", async () => {
    const { rpc } = setupClient({ profileError: { code: "42501", message: "permission denied for table profiles" } });
    const response = await POST(postRequest(completeBody));
    const payload = await json(response);

    expect(response.status).toBe(500);
    expect(payload).toMatchObject({ error: { code: "profile_update_failed" } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("handles duplicate ownership or slug races without claiming completion", async () => {
    const { draftQuery, rpc } = setupClient({ rpcError: { code: "23505", message: "Store name or ownership is already in use" } });
    const response = await POST(postRequest(completeBody));
    const payload = await json(response);

    expect(response.status).toBe(409);
    expect(payload).toMatchObject({ error: { code: "store_conflict" } });
    expect(draftQuery.delete).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("keeps the draft when the authoritative store RPC fails", async () => {
    const { draftQuery } = setupClient({ rpcError: { code: "XX000", message: "temporary database failure" } });
    const response = await POST(postRequest(completeBody));
    const payload = await json(response);

    expect(response.status).toBe(500);
    expect(payload).toMatchObject({ error: { code: "store_create_failed" } });
    expect(draftQuery.delete).not.toHaveBeenCalled();
  });

  it("does not require a product to complete onboarding", async () => {
    const { rpc } = setupClient({ rpcData: [{ store_id: "store-1", store_slug: "aster-store", lifecycle_status: "unpublished" }] });
    const response = await POST(postRequest({ ...completeBody, firstProduct: null }));

    expect(response.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith("create_store_for_current_user", expect.objectContaining({ p_first_product: null }));
  });
});
