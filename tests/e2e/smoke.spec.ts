import { test, expect } from "@playwright/test";

const ROUTES = [
  "/", "/use-cases/", "/use-cases/instagram-sellers/", "/use-cases/small-business/",
  "/use-cases/clothes/", "/use-cases/jewellery/", "/use-cases/digital-products/", "/features/", "/pricing/", "/how-it-works/",
  "/faq/", "/about/", "/contact/", "/blog/", "/privacy/", "/terms/",
  "/refund-policy/", "/acceptable-use/", "/signup/", "/login/", "/forgot-password/",
  "/reset-password/", "/verify-email/",
];

for (const route of ROUTES) {
  test(`route ${route} renders with header and footer`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
    if (!["/forgot-password/", "/reset-password/", "/verify-email/"].includes(route)) {
      await expect(page.getByRole("link", { name: /create your store/i }).first()).toBeVisible();
    }
  });
}

test("pricing page shows the three exact prices", async ({ page }) => {
  await page.goto("/pricing/");
  await expect(page.getByText("₹299")).toBeVisible();
  await expect(page.getByText("₹799")).toBeVisible();
  await expect(page.getByText("₹2,499")).toBeVisible();
});

test("blog article route renders", async ({ page }) => {
  await page.goto("/blog/how-to-create-online-store-whatsapp-orders/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Online Store");
});

test("testimonials are labelled preview only", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/preview only/i)).toBeVisible();
});
