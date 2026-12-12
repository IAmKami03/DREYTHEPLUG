import { expect, test, type Page } from "@playwright/test";

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });

test("sign up → save to wishlist → checkout saves the address → order history", async ({
  page,
}) => {
  const email = `amaka.${Date.now()}@example.com`;

  // 1. Create an account.
  await page.goto("/sign-up");
  await page.getByLabel("Full name").fill("Amaka Eze");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Phone (optional)").fill("08035551234");
  await page.getByLabel("Password", { exact: true }).fill("AmakaPass123");
  await page.getByRole("button", { name: /Create account/ }).click();
  await expect(page.getByRole("heading", { name: "Hi, Amaka" })).toBeVisible();

  // 2. Save a product to the wishlist and add it to the cart.
  await page.goto("/category/phones");
  await page.getByRole("link", { name: "Samsung Galaxy A55 5G" }).click();
  const save = page.getByRole("button", { name: "Save to wishlist" });
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("link", { name: "View cart" }).click();
  await page.getByRole("link", { name: /Checkout/ }).click();

  // 3. Details come from the account; a first address is saved by default.
  await expect(page.getByLabel("Full name")).toHaveValue("Amaka Eze");
  await expect(page.getByLabel("Phone")).toHaveValue("08035551234");
  await page.getByRole("radio", { name: /Lagos Mainland/ }).check();
  await page.getByLabel("Street address").fill("14 Herbert Macaulay Way");
  await page.getByLabel("City / area").fill("Yaba");
  await page.getByLabel("State", { exact: true }).selectOption("Lagos");
  await expect(page.getByLabel("Save this address to my account")).toBeChecked();
  await page.getByRole("button", { name: /Place order/ }).click();
  await expect(page.getByRole("heading", { name: "Complete your payment" })).toBeVisible();
  const reference = page.url().match(/DTP-[A-Z0-9]{6}/)![0];

  // 4. The account shows the order, the saved address and the wishlist.
  await page.goto("/account/orders");
  await expect(page.getByRole("link", { name: reference, exact: true })).toBeVisible();
  await expect(page.getByText("Awaiting payment").first()).toBeVisible();
  await shot(page, "7-account-orders");

  await page.goto("/account/addresses");
  await expect(page.locator("address").getByText("14 Herbert Macaulay Way")).toBeVisible();
  await expect(page.getByText("Default", { exact: true })).toBeVisible();
  await shot(page, "8-account-addresses");

  await page.goto("/account/wishlist");
  await expect(page.getByRole("link", { name: "Samsung Galaxy A55 5G" })).toBeVisible();
  await shot(page, "9-account-wishlist");

  // 5. Next time, checkout fills the saved address in.
  await page.goto("/product/samsung-galaxy-a55-5g");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.goto("/checkout");
  await expect(page.getByLabel("Street address")).toHaveValue("14 Herbert Macaulay Way");
  await expect(page.getByLabel("Save this address to my account")).toHaveCount(0);
});
