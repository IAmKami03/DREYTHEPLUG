import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** WCAG 2.0–2.2 A and AA rules. */
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const ADMIN = { email: "e2e.admin@dreytheplug.test", password: "E2eAdminPass1" };

async function expectNoViolations(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n${v.nodes
        .slice(0, 3)
        .map((n) => `    ${n.target.join(" ")}`)
        .join("\n")}`,
  );
  expect(summary, `${label}\n${summary.join("\n")}`).toEqual([]);
}

// Each test scans many pages in turn; on a cold dev server that outruns the
// default per-test limit, so give these tests triple the time.
test.slow();

/** Visit, wait for the page to settle, scan. */
async function scan(page: Page, path: string, ready: () => Promise<void>) {
  await page.goto(path);
  await ready();
  await expectNoViolations(page, path);
}

test("storefront pages meet WCAG AA", async ({ page }) => {
  const h1 = (name: string | RegExp) => () =>
    expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await scan(page, "/", () =>
    expect(
      page.getByRole("heading", { name: "Get plugged in to the latest gadgets" }),
    ).toBeVisible(),
  );
  await scan(page, "/category/phones", h1("Phones"));
  await scan(page, "/search?q=samsung", h1(/samsung/i));
  await scan(page, "/product/samsung-galaxy-a55-5g", h1("Samsung Galaxy A55 5G"));
  await scan(page, "/track-order", h1("Track your order"));
  await scan(page, "/faq", h1("Frequently asked questions"));
  await scan(page, "/contact", h1("Contact us"));
  await scan(page, "/about", h1("About us"));
  await scan(page, "/policies/returns", h1("Returns & refunds"));
  await scan(page, "/sign-in", () =>
    expect(page.getByLabel("Password", { exact: true })).toBeVisible(),
  );
  await scan(page, "/sign-up", () =>
    expect(page.getByLabel("Password", { exact: true })).toBeVisible(),
  );
  await scan(page, "/this-page-does-not-exist", h1(/not found/i));

  // Cart and checkout with an item in the cart, including validation errors shown.
  await page.goto("/product/samsung-galaxy-a55-5g");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await scan(page, "/cart", h1("Your cart"));
  await scan(page, "/checkout", h1("Checkout"));
  await page.getByRole("button", { name: /Place order/ }).click();
  await expect(page.getByText("Please check the highlighted fields.")).toBeVisible();
  await expectNoViolations(page, "/checkout with errors");
});

test("account and admin pages meet WCAG AA", async ({ page }) => {
  await page.goto("/sign-in?redirect=/admin");
  await page.getByLabel("Email").fill(ADMIN.email);
  await page.getByLabel("Password", { exact: true }).fill(ADMIN.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expectNoViolations(page, "/admin");

  const pages: [string, string][] = [
    ["/admin/orders", "Orders"],
    ["/admin/customers", "Customers"],
    ["/admin/products", "Products"],
    ["/admin/products/new", "Add product"],
    ["/admin/settings", "Settings"],
    ["/admin/delivery-zones", "Delivery zones"],
    ["/admin/coupons", "Discount codes"],
    ["/account", "Hi, E2E"],
    ["/account/addresses", "Addresses"],
    ["/account/details", "Account details"],
  ];
  for (const [path, heading] of pages) {
    await scan(page, path, () =>
      expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible(),
    );
  }
});

test("dark mode follows the device and meets WCAG AA", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const h1 = (name: string | RegExp) => () =>
    expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  await scan(page, "/", () =>
    expect(
      page.getByRole("heading", { name: "Get plugged in to the latest gadgets" }),
    ).toBeVisible(),
  );
  // No saved choice, so "System" applies the device's dark setting.
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await scan(page, "/category/phones", h1("Phones"));
  await scan(page, "/product/samsung-galaxy-a55-5g", h1("Samsung Galaxy A55 5G"));
  await scan(page, "/sign-in", () =>
    expect(page.getByLabel("Password", { exact: true })).toBeVisible(),
  );
  await page.goto("/product/samsung-galaxy-a55-5g");
  await page.getByRole("button", { name: "Add to cart" }).click();
  await scan(page, "/checkout", h1("Checkout"));
  await page.getByRole("button", { name: /Place order/ }).click();
  await expect(page.getByText("Please check the highlighted fields.")).toBeVisible();
  await expectNoViolations(page, "/checkout with errors (dark)");

  // Choosing Light overrides the device and survives a reload.
  await page.getByRole("button", { name: "Theme: System" }).click();
  const header = page.getByRole("banner");
  await header.getByText("Light", { exact: true }).click();
  await expect(header.getByRole("radio", { name: "Light" })).toBeChecked();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});
