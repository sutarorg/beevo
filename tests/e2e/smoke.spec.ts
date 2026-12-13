import { test, expect } from "@playwright/test";

const ROUTES = [
  "/", "/online-store-builder/", "/whatsapp-store-builder/", "/for-instagram-sellers/",
  "/for-small-business/", "/sell-clothes-online/", "/sell-jewellery-online/",
  "/sell-digital-products-online/", "/features/", "/pricing/", "/how-it-works/",
  "/faq/", "/about/", "/contact/", "/blog/", "/privacy/", "/terms/",
  "/refund-policy/", "/acceptable-use/", "/signup/", "/login/",
];

for (const route of ROUTES) {
  test(`route ${route} renders with header, footer and CTA`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("header")).toBeVisible();
    await expect(page.locator("footer")).toBeVisible();
    await expect(page.getByRole("link", { name: /create your store/i }).first()).toBeVisible();
  });
}

test("pricing page shows the three exact prices", async ({ page }) => {
  await page.goto("/pricing/");
  await expect(page.getByText("₹299")).toBeVisible();
  await expect(page.getByText("₹799")).toBeVisible();
  await expect(page.getByText("₹2,499")).toBeVisible();
});

test("blog article route renders", async ({ page }) => {
  await page.goto("/blog/whatsapp-order-handoff-explained/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("WhatsApp order handoff");
});

test("testimonials are labelled preview only", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText(/preview only/i)).toBeVisible();
});
