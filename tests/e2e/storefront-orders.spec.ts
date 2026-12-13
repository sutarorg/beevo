import { test, expect } from "@playwright/test";

const configured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
  process.env.E2E_PHASE4_PUBLIC_STORE_SLUG,
);

test.describe("Phase 4 public storefront and order handoff", () => {
  test.skip(!configured, "Set an isolated non-production public store fixture before running Phase 4 storefront E2E.");

  test("browses the shared storefront, collection and product routes", async ({ page }) => {
    const slug = process.env.E2E_PHASE4_PUBLIC_STORE_SLUG!;
    await page.goto(`/store/${slug}/`);
    await expect(page.getByText(/published and available/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /cart/i })).toBeVisible();
    const product = page.locator(".storefront-product a").first();
    if (await product.count()) {
      await product.click();
      await expect(page.getByRole("button", { name: /add to cart/i })).toBeVisible();
    }
  });

  test("labels WhatsApp as a customer-controlled handoff", async ({ page }) => {
    const slug = process.env.E2E_PHASE4_PUBLIC_STORE_SLUG!;
    await page.goto(`/store/${slug}/`);
    await expect(page.getByText(/customer-controlled|press send|does not confirm/i).first()).toBeVisible();
  });
});
