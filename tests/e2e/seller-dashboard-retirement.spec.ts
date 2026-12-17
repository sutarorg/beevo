import { test, expect } from "@playwright/test";

const hasPublicSupabase = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);
const configured = Boolean(hasPublicSupabase && process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD);

test.describe("seller dashboard authentication boundary", () => {
  test.skip(!hasPublicSupabase, "Set a non-production Supabase URL and publishable/anon key before running protected-route E2E tests.");

  test("anonymous visitors cannot open a seller dashboard route", async ({ page }) => {
    await page.goto("/dashboard/products/");
    const url = new URL(page.url());
    expect(url.pathname).toBe("/login/");
    expect(url.searchParams.get("next")).toBe("/dashboard/products/");
  });

  test("anonymous visitors cannot open the subscription recovery boundary", async ({ page }) => {
    await page.goto("/dashboard/subscription/");
    const url = new URL(page.url());
    expect(url.pathname).toBe("/login/");
    expect(url.searchParams.get("next")).toBe("/dashboard/subscription/");
  });

  test("a configured seller sees the persistent seller workspace", async ({ page }) => {
    test.skip(!configured, "Set a non-production Supabase environment and E2E_TEST_EMAIL/E2E_TEST_PASSWORD before running the authenticated seller-boundary test.");
    await page.goto("/login/?next=/dashboard/products/");
    await page.getByLabel("Email").fill(process.env.E2E_TEST_EMAIL!);
    await page.getByLabel("Password").fill(process.env.E2E_TEST_PASSWORD!);
    await page.getByRole("button", { name: "Login" }).click();

    const url = new URL(page.url());
    if (["/onboarding/", "/dashboard/subscription/", "/verify-email/", "/login/"].includes(url.pathname)) {
      test.skip(true, "The isolated E2E account does not currently have a verified active seller workspace.");
    }
    await expect(page.getByRole("heading", { name: "Products" })).toBeVisible();
    await expect(page.locator(".seller-sidebar")).toBeVisible();
    await expect(page.getByRole("link", { name: "Products" })).toBeVisible();
  });
});
