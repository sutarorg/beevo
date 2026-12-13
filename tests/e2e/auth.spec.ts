import { test, expect } from "@playwright/test";

const hasAuthEnvironment = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
  process.env.E2E_TEST_EMAIL &&
  process.env.E2E_TEST_PASSWORD,
);

test.describe("Phase 2 authentication boundaries", () => {
  test.skip(!hasAuthEnvironment, "Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or anon key), E2E_TEST_EMAIL and E2E_TEST_PASSWORD with a non-production Supabase account to run auth integration tests.");

  test("protected dashboard redirects an anonymous visitor to login", async ({ page }) => {
    await page.goto("/dashboard/");
    await expect(page).toHaveURL(/\/login\/\?next=.*dashboard/);
  });

  test("protected onboarding redirects an anonymous visitor to login", async ({ page }) => {
    await page.goto("/onboarding/");
    await expect(page).toHaveURL(/\/login\/\?next=.*onboarding/);
  });

  test("unauthenticated API requests are rejected", async ({ request }) => {
    const response = await request.get("/api/me/");
    expect(response.status()).toBe(401);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "unauthenticated" } });
  });
});

test.describe("configured Supabase account flow", () => {
  test.skip(!hasAuthEnvironment, "Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or anon key), E2E_TEST_EMAIL and E2E_TEST_PASSWORD with a non-production Supabase account to run auth integration tests.");

  test("login, session persistence and logout", async ({ page }) => {
    await page.goto("/login/");
    await page.getByLabel("Email").fill(process.env.E2E_TEST_EMAIL!);
    await page.getByLabel("Password").fill(process.env.E2E_TEST_PASSWORD!);
    await page.getByRole("button", { name: "Login" }).click();
    await expect(page).toHaveURL(/\/onboarding\/|\/dashboard\//);
    await page.reload();
    await expect(page).not.toHaveURL(/\/login\//);
    await page.getByRole("button", { name: /log out/i }).click();
    await expect(page).toHaveURL(/\/login\//);
  });

  test("password recovery has a non-enumerating success state", async ({ page }) => {
    await page.goto("/forgot-password/");
    await page.getByLabel("Email").fill(process.env.E2E_TEST_EMAIL!);
    await page.getByRole("button", { name: /send reset link/i }).click();
    await expect(page.getByText(/if an account uses that email/i)).toBeVisible();
  });
});
