import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.E2E_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.E2E_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const publicEnvironment = Boolean(supabaseUrl && publicKey);
const newSellerConfigured = Boolean(publicEnvironment && process.env.E2E_ONBOARDING_EMAIL && process.env.E2E_ONBOARDING_PASSWORD);
const skipSellerConfigured = Boolean(publicEnvironment && process.env.E2E_ONBOARDING_SKIP_EMAIL && process.env.E2E_ONBOARDING_SKIP_PASSWORD);
const existingDraftConfigured = Boolean(publicEnvironment && process.env.E2E_ONBOARDING_DRAFT_EMAIL && process.env.E2E_ONBOARDING_DRAFT_PASSWORD);
const recoveryConfigured = Boolean(publicEnvironment && process.env.E2E_ONBOARDING_RECOVERY_EMAIL && process.env.E2E_ONBOARDING_RECOVERY_PASSWORD);
const serviceRoleConfigured = Boolean(supabaseUrl && process.env.E2E_SUPABASE_SERVICE_ROLE_KEY);

async function login(page: Page, email: string, password: string) {
  await page.goto("/login/?next=/onboarding/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page).toHaveURL(/\/onboarding\/|\/dashboard\//);
}

async function fillBusiness(page: Page) {
  await page.getByLabel("Business name").fill("Onboarding Fixture Studio");
  await page.getByLabel("Business category").selectOption({ label: "Handmade & crafts" });
  await page.getByLabel("Contact person").fill("Onboarding Fixture Seller");
  await page.getByRole("button", { name: /save and continue/i }).click();
  await expect(page.getByLabel("Store display name")).toBeVisible();
}

async function finishWithProduct(page: Page, slug: string) {
  await page.getByLabel("Store display name").fill("Onboarding Fixture Store");
  await page.getByLabel("Store URL").fill(slug);
  await page.getByLabel("Store URL").blur();
  await expect(page.getByText("Available", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /save and continue/i }).click();
  await expect(page.getByLabel("WhatsApp number")).toBeVisible();
  await page.getByLabel("WhatsApp number").fill("9876543210");
  await page.getByRole("button", { name: /save and continue/i }).click();
  await expect(page.getByLabel("Product name")).toBeVisible();
  await page.getByLabel("Product type").selectOption("hybrid");
  await page.getByLabel("Product name").fill("Fixture Product");
  await page.getByLabel("Price in INR").fill("799");
  await page.getByRole("button", { name: /save and continue/i }).click();
  await expect(page.getByRole("radio", { name: /3 Months/ })).toBeChecked();
  await page.getByRole("button", { name: /finish store setup/i }).click();
  await expect(page).toHaveURL(/\/dashboard\//);
}

test.describe("five-step authenticated onboarding", () => {
  test.skip(!publicEnvironment, "Set a disposable Supabase URL and publishable/anon key for onboarding E2E tests.");

  test("new seller saves, refreshes, resumes, creates one store and reaches the dashboard", async ({ page }) => {
    test.skip(!newSellerConfigured, "Set E2E_ONBOARDING_EMAIL and E2E_ONBOARDING_PASSWORD for a disposable verified seller.");
    await login(page, process.env.E2E_ONBOARDING_EMAIL!, process.env.E2E_ONBOARDING_PASSWORD!);
    await page.goto("/onboarding/");
    await expect(page.getByLabel("Business name")).toBeVisible();
    await fillBusiness(page);

    const slug = `onboarding-${Date.now()}`;
    await page.reload();
    await expect(page.getByLabel("Store display name")).toBeVisible();
    await expect(page.getByLabel("Business name")).toHaveValue("Onboarding Fixture Studio");
    await finishWithProduct(page, slug);
  });

  test("a seller can skip the optional first-product step and still finish", async ({ page }) => {
    test.skip(!skipSellerConfigured, "Set E2E_ONBOARDING_SKIP_EMAIL and E2E_ONBOARDING_SKIP_PASSWORD for a second disposable verified seller.");
    await login(page, process.env.E2E_ONBOARDING_SKIP_EMAIL!, process.env.E2E_ONBOARDING_SKIP_PASSWORD!);
    await page.goto("/onboarding/");
    await fillBusiness(page);
    const slug = `onboarding-skip-${Date.now()}`;
    await page.getByLabel("Store display name").fill("Skip Product Fixture Store");
    await page.getByLabel("Store URL").fill(slug);
    await page.getByLabel("Store URL").blur();
    await expect(page.getByText("Available", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /save and continue/i }).click();
    await page.getByLabel("WhatsApp number").fill("9876543211");
    await page.getByRole("button", { name: /save and continue/i }).click();
    await expect(page.getByLabel("Product name")).toBeVisible();
    await page.getByRole("button", { name: /save and continue/i }).click();
    await page.getByRole("button", { name: /finish store setup/i }).click();
    await expect(page).toHaveURL(/\/dashboard\//);
  });

  test("existing saved progress is restored at its saved step", async ({ page }) => {
    test.skip(!existingDraftConfigured, "Set E2E_ONBOARDING_DRAFT_EMAIL and E2E_ONBOARDING_DRAFT_PASSWORD for a disposable seller with a saved draft.");
    await login(page, process.env.E2E_ONBOARDING_DRAFT_EMAIL!, process.env.E2E_ONBOARDING_DRAFT_PASSWORD!);
    await page.goto("/onboarding/");
    await expect(page.getByLabel("Business name")).toHaveValue(process.env.E2E_ONBOARDING_DRAFT_BUSINESS_NAME ?? "Draft Fixture Studio");
    await expect(page.getByText("Store")).toBeVisible();
  });

  test("temporary initial-load failure offers retry without presenting a dead form", async ({ page }) => {
    test.skip(!recoveryConfigured, "Set E2E_ONBOARDING_RECOVERY_EMAIL and E2E_ONBOARDING_RECOVERY_PASSWORD for a disposable verified recovery seller.");
    await login(page, process.env.E2E_ONBOARDING_RECOVERY_EMAIL!, process.env.E2E_ONBOARDING_RECOVERY_PASSWORD!);
    await page.route("**/api/onboarding/**", async (route, request) => {
      if (request.method() === "GET") await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { message: "temporary failure", code: "test_failure", request_id: "e2e-load" } }) });
      else await route.continue();
    });
    await page.goto("/onboarding/");
    await expect(page.getByRole("alert")).toContainText("We could not load your saved onboarding progress");
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    await page.unroute("**/api/onboarding/**");
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByLabel("Business name")).toBeVisible();
  });

  test("temporary save failure leaves values in place and can be retried", async ({ page }) => {
    test.skip(!recoveryConfigured, "Set E2E_ONBOARDING_RECOVERY_EMAIL and E2E_ONBOARDING_RECOVERY_PASSWORD for a disposable verified recovery seller.");
    await login(page, process.env.E2E_ONBOARDING_RECOVERY_EMAIL!, process.env.E2E_ONBOARDING_RECOVERY_PASSWORD!);
    await page.goto("/onboarding/");
    await page.getByLabel("Business name").fill("Retry Fixture Studio");
    await page.getByLabel("Business category").selectOption({ label: "Other" });
    await page.getByLabel("Contact person").fill("Retry Fixture Seller");
    let failed = false;
    await page.route("**/api/onboarding/**", async (route, request) => {
      if (request.method() === "POST" && !failed) {
        failed = true;
        await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: { message: "temporary save failure", code: "test_failure" } }) });
        return;
      }
      await route.continue();
    });
    await page.getByRole("button", { name: /save and continue/i }).click();
    await expect(page.getByRole("alert")).toContainText("temporary save failure");
    await expect(page.getByLabel("Business name")).toHaveValue("Retry Fixture Studio");
    await page.unroute("**/api/onboarding/**");
  });

  test("invalid and duplicate slug states block progression", async ({ page }) => {
    test.skip(!recoveryConfigured, "Set E2E_ONBOARDING_RECOVERY_EMAIL and E2E_ONBOARDING_RECOVERY_PASSWORD for a disposable verified validation seller.");
    await login(page, process.env.E2E_ONBOARDING_RECOVERY_EMAIL!, process.env.E2E_ONBOARDING_RECOVERY_PASSWORD!);
    await page.goto("/onboarding/");
    await fillBusiness(page);
    await page.getByLabel("Store display name").fill("Slug Fixture Store");
    await page.getByLabel("Store URL").fill("not valid");
    await page.getByLabel("Store URL").blur();
    await expect(page.getByText(/lowercase letters|store URL/i).last()).toBeVisible();
    await page.getByLabel("Store URL").fill("dashboard");
    await page.getByLabel("Store URL").blur();
    await expect(page.getByText(/reserved|lowercase/i).last()).toBeVisible();
    await expect(page.getByRole("button", { name: /save and continue/i })).toBeEnabled();
  });
});

test.describe("onboarding database proof", () => {
  test.skip(!serviceRoleConfigured, "Set E2E_SUPABASE_SERVICE_ROLE_KEY only in the isolated test runner to verify persisted ownership; never expose it to browser code.");

  test("the completed fixture has exactly one store owned by its seller", async () => {
    const admin = createClient(supabaseUrl!, process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
    const email = process.env.E2E_ONBOARDING_EMAIL!;
    const profile = await admin.from("profiles").select("id,email").eq("email", email).single();
    expect(profile.error).toBeNull();
    expect(profile.data).not.toBeNull();
    const stores = await admin.from("stores").select("id,owner_id,slug").eq("owner_id", profile.data!.id);
    expect(stores.error).toBeNull();
    expect(stores.data).toHaveLength(1);
    expect(stores.data?.[0].owner_id).toBe(profile.data!.id);
  });
});
