import { test, expect } from "@playwright/test";

const hasPublicSupabase = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
);
const configured = Boolean(hasPublicSupabase && process.env.E2E_TEST_EMAIL && process.env.E2E_TEST_PASSWORD);

test.describe("Phase 3 seller product workspace", () => {
  test.skip(!hasPublicSupabase, "Set a non-production Supabase URL and publishable/anon key before running product-boundary E2E tests.");

  test("seller can open the persisted product workspace and category manager", async ({ page }) => {
    test.skip(!configured, "Set a non-production Supabase environment and E2E_TEST_EMAIL/E2E_TEST_PASSWORD before running product-management E2E tests.");
    await page.goto("/login/");
    await page.getByLabel("Email").fill(process.env.E2E_TEST_EMAIL!);
    await page.getByLabel("Password").fill(process.env.E2E_TEST_PASSWORD!);
    await page.getByRole("button", { name: "Login" }).click();
    await expect(page).toHaveURL(/\/onboarding\/|\/dashboard\//);
    if (page.url().includes("/onboarding/")) test.skip(true, "The isolated E2E account needs a completed store.");
    await page.goto("/dashboard/products/");
    await expect(page.getByRole("heading", { name: "Your products" })).toBeVisible();
    await page.goto("/dashboard/categories/");
    await expect(page.getByRole("heading", { name: "Categories" })).toBeVisible();
  });

  test("anonymous visitors cannot open the seller product workspace", async ({ page }) => {
    await page.goto("/dashboard/products/");
    await expect(page).toHaveURL(/\/login\/\?next=.*dashboard\/products/);
  });
});
