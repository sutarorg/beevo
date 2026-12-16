import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.hoisted(() => vi.fn());
const createAdminClient = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({ getCurrentUser, createAdminClient }));

import { adminErrorResponse, getAdminContext, isAdminConfigurationError } from "@/lib/server/admin";

const user = {
  id: "admin-user-1",
  email: "admin@example.com",
  email_confirmed_at: "2026-12-13T00:00:00.000Z",
};

function setupRegistry(result: { data: unknown; error: unknown }) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    maybeSingle: vi.fn(async () => result),
  };
  createAdminClient.mockReturnValue({ from: vi.fn(() => query) });
  return query;
}

describe("getAdminContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUser.mockResolvedValue({ user, error: null, supabase: {} });
  });

  it("allows only an enabled super-admin registry row", async () => {
    const query = setupRegistry({ data: { user_id: user.id, role: "super_admin", enabled: true }, error: null });

    const result = await getAdminContext();

    expect(result.error).toBeNull();
    expect(result.context?.user.id).toBe(user.id);
    expect(query.eq).toHaveBeenNthCalledWith(1, "user_id", user.id);
    expect(query.eq).toHaveBeenNthCalledWith(2, "role", "super_admin");
  });

  it("stops before the registry for unauthenticated or unverified users", async () => {
    getCurrentUser.mockResolvedValueOnce({ user: null, error: null, supabase: {} });
    expect(await getAdminContext()).toEqual({ context: null, error: "unauthenticated" });
    expect(createAdminClient).not.toHaveBeenCalled();

    getCurrentUser.mockResolvedValueOnce({ user: { ...user, email_confirmed_at: null }, error: null, supabase: {} });
    expect(await getAdminContext()).toEqual({ context: null, error: "unverified" });
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it.each([
    [{ data: null, error: null }, "unregistered"],
    [{ data: { user_id: user.id, role: "super_admin", enabled: false }, error: null }, "disabled"],
  ] as const)("denies a registry row that is %s", async (registry, expected) => {
    setupRegistry(registry);

    const result = await getAdminContext();

    expect(result).toEqual({ context: null, error: expected });
  });

  it("maps an unapplied or stale admin table to configuration without granting access", async () => {
    setupRegistry({
      data: null,
      error: { code: "PGRST205", message: "Could not find the table public.admin_users in the schema cache" },
    });

    const result = await getAdminContext();

    expect(result).toEqual({ context: null, error: "configuration" });
    expect(adminErrorResponse(result.error!)).toMatchObject({ status: 503, code: "admin_not_configured" });
  });

  it("keeps a database outage distinct from a missing migration", async () => {
    setupRegistry({ data: null, error: { code: "XX000", message: "upstream database unavailable" } });

    const result = await getAdminContext();

    expect(result).toEqual({ context: null, error: "unavailable" });
    expect(adminErrorResponse(result.error!)).toMatchObject({ status: 503, code: "admin_registry_unavailable" });
  });

  it("maps a missing service-role key to configuration", async () => {
    createAdminClient.mockImplementation(() => {
      throw new Error("Supabase service-role configuration is missing");
    });

    const result = await getAdminContext();

    expect(result).toEqual({ context: null, error: "configuration" });
  });

  it("does not expose the registry as a browser authorization control", () => {
    expect(isAdminConfigurationError({ code: "PGRST205", message: "schema cache" })).toBe(true);
    expect(isAdminConfigurationError({ code: "XX000", message: "database unavailable" })).toBe(false);
  });
});
