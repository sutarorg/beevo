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

test("seller stories rotate through supplied profiles and support letter selection", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Priya Sharma")).toBeVisible();
  await expect(page.getByRole("tab", { name: /Show Ananya Patel/i })).toBeVisible();
  await page.getByRole("tab", { name: /Show Ananya Patel/i }).click();
  await expect(page.getByText("Ananya Patel")).toBeVisible();
  await expect(page.locator(".ring .rc")).toHaveCount(15);
});

test("browser identity assets and discoverable metadata are served", async ({ page, request }) => {
  const favicon = await request.get("/favicon.ico");
  expect(favicon.ok()).toBe(true);
  expect(favicon.headers()["content-type"]).toMatch(/image\/x-icon|image\/vnd\.microsoft\.icon|application\/octet-stream/);
  const faviconPng = await request.get("/favicon-32.png");
  expect(faviconPng.ok()).toBe(true);
  expect(faviconPng.headers()["content-type"]).toMatch(/image\/png/);
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute("href", "/icon.svg");
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href", /favicon\.ico|icon/);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", /manifest\.webmanifest/);
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(2);
});

test("not-found route gives a recoverable state", async ({ page }) => {
  const response = await page.goto("/this-route-does-not-exist/");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: /back to home/i })).toBeVisible();
});
