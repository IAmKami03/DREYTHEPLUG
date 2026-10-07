import { expect, test, type Page } from "@playwright/test";

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });

// The E2E API runs a fake Paystack on :4101 that sends signed webhooks back to it.
test("card checkout → Paystack → webhook confirms → order shows paid", async ({ page }) => {
  await page.goto("/product/samsung-galaxy-a55-5g");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.getByRole("link", { name: /Checkout/ }).click();

  await page.getByLabel("Full name").fill("Tunde Bakare");
  await page.getByLabel("Email").fill("tunde.e2e@example.com");
  await page.getByLabel("Phone").fill("08039876543");
  await page.getByRole("radio", { name: /Pick up in store/ }).check();
  await page.getByRole("radio", { name: /Card, bank or USSD/ }).check();
  await shot(page, "10-checkout-card");
  await page.getByRole("button", { name: /Continue to payment/ }).click();

  // On "Paystack".
  await expect(page.getByRole("heading", { name: "Test Paystack checkout" })).toBeVisible();
  await page.getByRole("button", { name: "Pay now" }).click();

  // Back on the order page: the webhook marks it paid (the redirect alone never does).
  await expect(page).toHaveURL(/\/order\/DTP-[A-Z0-9]{6}$/);
  await expect(page.getByText(/Payment confirmed · Receipt RCP-\d{4}-\d{6}/)).toBeVisible();
  await expect(page.getByText("Card, bank or USSD (Paystack)").first()).toBeVisible();
  await shot(page, "11-order-paid-by-card");
});

test("a customer who leaves Paystack without paying can pay later from the order page", async ({
  page,
}) => {
  await page.goto("/product/samsung-galaxy-a55-5g");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.goto("/checkout");
  await page.getByLabel("Full name").fill("Kemi Ade");
  await page.getByLabel("Email").fill("kemi.e2e@example.com");
  await page.getByLabel("Phone").fill("08031112222");
  await page.getByRole("radio", { name: /Pick up in store/ }).check();
  await page.getByRole("radio", { name: /Card, bank or USSD/ }).check();
  await page.getByRole("button", { name: /Continue to payment/ }).click();
  await expect(page.getByRole("heading", { name: "Test Paystack checkout" })).toBeVisible();

  // They go back instead of paying.
  await page.goBack();
  await page.goBack();
  const orderUrl = await page.evaluate(() => {
    const tokens = JSON.parse(localStorage.getItem("dtp-order-tokens") ?? "{}") as Record<
      string,
      string
    >;
    return `/order/${Object.keys(tokens).at(-1)}`;
  });
  await page.goto(orderUrl);
  await expect(page.getByRole("heading", { name: "Complete your payment" })).toBeVisible();
  await shot(page, "12-order-card-unpaid");
  await page.getByRole("button", { name: /Pay ₦[\d,]+ now/ }).click();
  await page.getByRole("button", { name: "Pay now" }).click();
  await expect(page.getByText(/Payment confirmed · Receipt/)).toBeVisible();
});
