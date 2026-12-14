import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const createClient = vi.hoisted(() => vi.fn());
const uploadMedia = vi.hoisted(() => vi.fn());
const removeMedia = vi.hoisted(() => vi.fn());
const uploadBucket = vi.hoisted(() => vi.fn(() => "store-assets"));
const isR2Bucket = vi.hoisted(() => vi.fn(() => false));

vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/server/media-storage", () => ({ uploadMedia, removeMedia, uploadBucket, isR2Bucket }));

import { POST } from "@/app/api/onboarding/logo/route";

const user = { id: "user-1", email: "seller@example.com", email_confirmed_at: "2026-12-13T00:00:00.000Z" };

function query<T>(result: { data: T; error: unknown }) {
  const builder = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    update: vi.fn(() => builder),
    maybeSingle: vi.fn(async () => result),
  };
  return builder;
}

type StoreRow = { id: string; logo_path: string | null; logo_storage_bucket: string };

function setup({ updatedStore = { id: "store-1", logo_path: "store-1/logo-new.png", logo_storage_bucket: "store-assets" }, updateError = null }: { updatedStore?: StoreRow | null; updateError?: unknown } = {}) {
  const readQuery = query<StoreRow>({ data: { id: "store-1", logo_path: null, logo_storage_bucket: "store-assets" }, error: null });
  const updateQuery = query<StoreRow | null>({ data: updatedStore, error: updateError });
  createClient.mockResolvedValue({
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }) },
    from: vi.fn((table: string) => {
      if (table !== "stores") throw new Error(`unexpected table ${table}`);
      return readQuery.select.mock.calls.length === 0 ? readQuery : updateQuery;
    }),
  });
  return { readQuery, updateQuery };
}

function request() {
  const form = new FormData();
  form.set("file", new File([new Uint8Array([1, 2, 3])], "logo.png", { type: "image/png" }));
  return new NextRequest("https://beevo.test/api/onboarding/logo/", {
    method: "POST",
    headers: { origin: "https://beevo.test", "x-request-id": "logo-test" },
    body: form,
  });
}

describe("POST /api/onboarding/logo/", () => {
  beforeEach(() => {
    createClient.mockReset();
    uploadMedia.mockReset();
    removeMedia.mockReset();
    uploadBucket.mockReset().mockReturnValue("store-assets");
    isR2Bucket.mockReset().mockReturnValue(false);
    uploadMedia.mockResolvedValue(undefined);
    removeMedia.mockResolvedValue(undefined);
  });

  it("persists the owner-scoped logo update after the upload succeeds", async () => {
    const { updateQuery } = setup();
    const response = await POST(request());
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ ok: true, storageBucket: "store-assets" });
    expect(updateQuery.update).toHaveBeenCalledWith(expect.objectContaining({ logo_path: expect.stringContaining("store-1/logo-") }));
    expect(updateQuery.select).toHaveBeenCalledWith("id,logo_path,logo_storage_bucket");
    expect(uploadMedia).toHaveBeenCalledOnce();
  });

  it("does not claim success when the owner-scoped database update affects no row", async () => {
    setup({ updatedStore: null });
    const response = await POST(request());
    const payload = await response.json();

    expect(response.status).toBe(500);
    expect(payload).toMatchObject({ error: { code: "logo_save_failed", request_id: "logo-test" } });
    expect(removeMedia).toHaveBeenCalledOnce();
  });
});
