import { expect, test, type Page } from "@playwright/test";

/** Full-page screenshots for design review (test-results/ is git-ignored). */
const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });

// Created by apps/api/src/scripts/e2e-server.ts (test-only account).
const ADMIN = { email: "e2e.admin@dreytheplug.test", password: "E2eAdminPass1" };

test("browse → cart → bank-transfer checkout → admin confirms → order shows paid", async ({
  page,
  browser,
}) => {
  // 1. Browse: home → Phones → a product.
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Get plugged in to the latest gadgets" }),
  ).toBeVisible();
  await page.goto("/category/phones");
  await expect(page.getByRole("heading", { level: 1, name: "Phones" })).toBeVisible();
  await page.getByRole("link", { name: "Samsung Galaxy A55 5G" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Samsung Galaxy A55 5G" }),
  ).toBeVisible();

  // 2. Pick a variant and add two to the cart.
  await page.getByRole("radio", { name: "256GB" }).click();
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await expect(
    page.getByRole("status").getByText("2 × Samsung Galaxy A55 5G added to your cart."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Cart, 2 items" })).toBeVisible();

  // 3. Cart → checkout.
  await page.getByRole("link", { name: "View cart" }).click();
  await expect(page.getByRole("heading", { name: "Your cart" })).toBeVisible();
  await expect(page.getByText("₦1,030,000").first()).toBeVisible(); // 2 × ₦515,000
  await shot(page, "1-cart");
  await page.getByRole("link", { name: /Checkout/ }).click();

  // 4. Fill in details as a guest, deliver to Lagos Mainland, pay by transfer.
  await page.getByLabel("Full name").fill("Ngozi Adeyemi");
  await page.getByLabel("Email").fill("ngozi.e2e@example.com");
  await page.getByLabel("Phone").fill("08031234567");
  await page.getByRole("radio", { name: /Lagos Mainland/ }).check();
  await page.getByLabel("Street address").fill("5 Admiralty Way");
  await page.getByLabel("City / area").fill("Yaba");
  await page.getByLabel("State", { exact: true }).selectOption("Lagos");
  await page.getByLabel("Discount code").fill("WELCOME10");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText(/WELCOME10 applied/)).toBeVisible();

  // ₦1,030,000 − ₦20,000 (10% capped) + ₦3,000 delivery
  const place = page.getByRole("button", { name: "Place order · ₦1,013,000" });
  await expect(place).toBeEnabled();
  await shot(page, "2-checkout");
  await place.click();

  // 5. Order page with bank details; the token has moved out of the URL.
  await expect(page).toHaveURL(/\/order\/DTP-[A-Z0-9]{6}\?placed=1$/);
  const reference = page.url().match(/DTP-[A-Z0-9]{6}/)![0];
  await expect(page.getByRole("heading", { name: "Complete your payment" })).toBeVisible();
  await expect(page.getByText("0123456789")).toBeVisible();
  await expect(page.getByText("Awaiting payment")).toBeVisible();
  await shot(page, "3-order-awaiting-payment");

  // 6. Staff signs in (separate browser session) and confirms the transfer.
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await admin.goto("/sign-in?redirect=/admin/orders");
  await admin.getByLabel("Email").fill(ADMIN.email);
  await admin.getByLabel("Password").fill(ADMIN.password);
  await admin.getByRole("button", { name: "Sign in" }).click();
  await expect(admin.getByRole("heading", { name: "Orders" })).toBeVisible();
  await admin.getByRole("link", { name: reference }).click();
  await expect(admin.getByRole("heading", { name: "Confirm bank transfer" })).toBeVisible();
  await shot(admin, "4-admin-order");
  admin.once("dialog", (d) => void d.accept());
  await admin.getByRole("button", { name: "Confirm payment received" }).click();
  await expect(admin.getByText(/Receipt RCP-\d{4}-\d{6}/)).toBeVisible();
  await adminContext.close();

  // 7. The customer's order page now shows it as paid, with a receipt to download.
  await page.reload();
  await expect(page.getByText(/Payment confirmed · Receipt RCP-\d{4}-\d{6}/)).toBeVisible();
  await shot(page, "5-order-paid");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download receipt" }).click();
  expect((await download).suggestedFilename()).toMatch(/^RCP-\d{4}-\d{6}\.pdf$/);
});
