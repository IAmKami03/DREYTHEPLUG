import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CheckoutSettings, PublicUser, Quote, SavedAddress } from "@dtp/shared";
import { useCartStore } from "~/stores/cart";
import type * as Redirect from "~/lib/redirect";
import CheckoutPage from "./checkout";

const leaveSite = vi.hoisted(() => vi.fn());
vi.mock("~/lib/redirect", async (importOriginal) => ({
  ...(await importOriginal<typeof Redirect>()),
  leaveSite,
}));

const ID = (c: string) => c.repeat(24);

const settings: CheckoutSettings = {
  currency: "NGN",
  paymentMethods: ["bank_transfer"],
  transferWindowHours: 24,
  pickup: { enabled: true, address: "12 Shop Street, Ikeja", hours: "Mon–Sat" },
  zones: [
    {
      id: ID("a"),
      name: "Lagos Mainland",
      description: "Ikeja, Yaba",
      fee: 300_000,
      eta: "1–2 days",
      sortOrder: 0,
      isActive: true,
    },
  ],
};

/** Server pricing stand-in: 2 × ₦450,000, optional zone fee and SAVE10 coupon. */
function fakeQuote(body: {
  deliveryMethod?: string;
  deliveryZoneId?: string;
  couponCode?: string;
}): Quote {
  const subtotal = 900_000_00;
  const discount = body.couponCode === "SAVE10" ? 90_000_00 : 0;
  const deliveryFee = body.deliveryMethod === "delivery" && body.deliveryZoneId ? 300_000 : 0;
  return {
    lines: [
      {
        productId: ID("b"),
        variantId: ID("c"),
        slug: "iphone-15",
        name: "iPhone 15",
        variantLabel: "128GB / Black",
        sku: "IP15",
        unitPrice: 450_000_00,
        quantity: 2,
        available: 5,
        lineTotal: subtotal,
      },
    ],
    subtotal,
    discount,
    ...(discount ? { coupon: { code: "SAVE10", description: "10% off" } } : {}),
    deliveryFee,
    total: subtotal - discount + deliveryFee,
    currency: "NGN",
    issues:
      body.couponCode && body.couponCode !== "SAVE10"
        ? [{ code: "COUPON", message: "That code isn't valid." }]
        : [],
  };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let orderResponse: () => Response;
let signedIn: PublicUser | null = null;
let savedAddresses: SavedAddress[] = [];
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (url.endsWith("/auth/me"))
    return signedIn
      ? json(200, { user: signedIn })
      : json(401, { error: { code: "UNAUTHORIZED", message: "x" } });
  if (url.endsWith("/account/addresses")) return json(200, { items: savedAddresses });
  if (url.endsWith("/auth/refresh"))
    return json(401, { error: { code: "UNAUTHORIZED", message: "x" } });
  if (url.endsWith("/checkout/settings")) return json(200, settings);
  if (url.endsWith("/orders/DTP-24A7K9/paystack"))
    return json(200, { authorizationUrl: "https://checkout.paystack.com/abc" });
  if (url.endsWith("/checkout/quote")) return json(200, fakeQuote(JSON.parse(String(init?.body))));
  if (url.endsWith("/orders")) return orderResponse();
  throw new Error(`unexpected ${url}`);
});

function renderCheckout() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/checkout", element: <CheckoutPage /> },
      { path: "/order/:ref", element: <p>Order page</p> },
    ],
    { initialEntries: ["/checkout"] },
  );
  render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const orderBody = () => {
  const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/orders"));
  return JSON.parse(String(call![1]!.body));
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  leaveSite.mockClear();
  settings.paymentMethods = ["bank_transfer"];
  signedIn = null;
  savedAddresses = [];
  orderResponse = () =>
    json(201, { order: { reference: "DTP-24A7K9" }, accessToken: "tok123", bankAccounts: [] });
  useCartStore.setState({
    hydrated: true,
    lines: [
      {
        productId: ID("b"),
        variantId: ID("c"),
        quantity: 2,
        name: "iPhone 15",
        slug: "iphone-15",
        variantLabel: "128GB / Black",
        unitPrice: 450_000_00,
        maxQuantity: 5,
      },
    ],
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function fillDetails(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Full name"), "Chidi Okafor");
  await user.type(screen.getByLabelText("Email"), "chidi@example.com");
  await user.type(screen.getByLabelText("Phone"), "08030000000");
}

describe("CheckoutPage", () => {
  it("shows server-priced totals and adds the delivery fee once an area is chosen", async () => {
    const user = userEvent.setup();
    renderCheckout();
    const summary = await screen.findByRole("complementary", { name: "Order summary" });
    // Subtotal (the line total shows the same amount).
    await waitFor(() => expect(within(summary).getAllByText("₦900,000").length).toBeGreaterThan(0));
    expect(within(summary).getByText("Calculated at checkout")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /Lagos Mainland/ }));
    await waitFor(() =>
      expect(within(summary).getByText("₦903,000", { selector: "dd" })).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /Place order · ₦903,000/ })).toBeEnabled();
  });

  it("blocks submission and highlights missing details", async () => {
    const user = userEvent.setup();
    renderCheckout();
    const place = await screen.findByRole("button", { name: /Place order/ });
    await waitFor(() => expect(place).toBeEnabled());
    await user.click(place);

    expect(await screen.findByText("Please check the highlighted fields.")).toBeInTheDocument();
    expect(screen.getByText("Enter your name")).toBeInTheDocument();
    expect(screen.getByText("Choose a delivery area")).toBeInTheDocument();
    expect(screen.getByLabelText("Street address")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/orders"))).toBe(false);
  });

  it("applies a discount code and places the order with the total the customer saw", async () => {
    const user = userEvent.setup();
    const router = renderCheckout();
    await screen.findByRole("radio", { name: /Lagos Mainland/ });
    await fillDetails(user);
    await user.click(screen.getByRole("radio", { name: /Lagos Mainland/ }));
    await user.type(screen.getByLabelText("Street address"), "12 Allen Avenue");
    await user.type(screen.getByLabelText("City / area"), "Ikeja");
    await user.selectOptions(screen.getByLabelText("State"), "Lagos");
    await user.type(screen.getByLabelText("Discount code"), "save10");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText(/SAVE10 applied/)).toBeInTheDocument();

    const place = await screen.findByRole("button", { name: /Place order · ₦813,000/ });
    await user.click(place);

    await waitFor(() => expect(router.state.location.pathname).toBe("/order/DTP-24A7K9"));
    expect(router.state.location.search).toContain("token=tok123");
    expect(orderBody()).toMatchObject({
      items: [{ productId: ID("b"), variantId: ID("c"), quantity: 2 }],
      customer: { name: "Chidi Okafor", email: "chidi@example.com", phone: "08030000000" },
      deliveryMethod: "delivery",
      deliveryZoneId: ID("a"),
      address: { line1: "12 Allen Avenue", city: "Ikeja", state: "Lagos" },
      couponCode: "SAVE10",
      paymentMethod: "bank_transfer",
      expectedTotal: 900_000_00 - 90_000_00 + 300_000,
    });
    expect(useCartStore.getState().lines).toEqual([]);
  });

  it("explains an invalid discount code without blocking checkout", async () => {
    const user = userEvent.setup();
    renderCheckout();
    await user.type(await screen.findByLabelText("Discount code"), "NOPE1");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(await screen.findByText("That code isn't valid.")).toBeInTheDocument();
  });

  it("supports in-store pickup without an address", async () => {
    const user = userEvent.setup();
    renderCheckout();
    await user.click(await screen.findByRole("radio", { name: /Pick up in store/ }));
    await fillDetails(user);
    expect(screen.queryByLabelText("Street address")).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: /Place order · ₦900,000/ }));
    await waitFor(() =>
      expect(orderBody()).toMatchObject({ deliveryMethod: "pickup", expectedTotal: 900_000_00 }),
    );
    expect(orderBody().address).toBeUndefined();
  });

  it("keeps the cart and explains when stock or prices changed", async () => {
    orderResponse = () =>
      json(409, { error: { code: "CART_CHANGED", message: "Only 1 of iPhone 15 available." } });
    const user = userEvent.setup();
    renderCheckout();
    await user.click(await screen.findByRole("radio", { name: /Pick up in store/ }));
    await fillDetails(user);
    await user.click(await screen.findByRole("button", { name: /Place order/ }));
    expect(await screen.findByText(/Only 1 of iPhone 15 available/)).toBeInTheDocument();
    expect(useCartStore.getState().lines).toHaveLength(1);
  });
});

describe("CheckoutPage for signed-in customers", () => {
  const ada: PublicUser = {
    id: ID("d"),
    name: "Ada Obi",
    email: "ada@example.com",
    phone: "08031234567",
    role: "customer",
    createdAt: "2026-01-01T00:00:00Z",
  };
  const office: SavedAddress = {
    id: ID("e"),
    label: "Office",
    fullName: "Ada Obi",
    phone: "08031234567",
    line1: "1 Broad Street",
    city: "Lagos Island",
    state: "Lagos",
    isDefault: true,
  };

  it("fills in the default saved address and doesn't save it again", async () => {
    signedIn = ada;
    savedAddresses = [office];
    const user = userEvent.setup();
    renderCheckout();
    expect(await screen.findByDisplayValue("1 Broad Street")).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toHaveValue("Ada Obi");
    expect(screen.queryByLabelText("Save this address to my account")).not.toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: /Lagos Mainland/ }));
    await user.click(await screen.findByRole("button", { name: /Place order · ₦903,000/ }));
    await waitFor(() =>
      expect(orderBody()).toMatchObject({
        customer: { email: "ada@example.com" },
        address: { line1: "1 Broad Street", city: "Lagos Island", state: "Lagos" },
      }),
    );
    expect(orderBody().saveAddress).toBeUndefined();
  });

  it("offers to save a new address, ticked by default for a first address", async () => {
    signedIn = ada;
    const user = userEvent.setup();
    renderCheckout();
    await user.click(await screen.findByRole("radio", { name: /Lagos Mainland/ }));
    await user.type(screen.getByLabelText("Street address"), "12 Allen Avenue");
    await user.type(screen.getByLabelText("City / area"), "Ikeja");
    await user.selectOptions(screen.getByLabelText("State", { exact: true }), "Lagos");
    expect(screen.getByLabelText("Save this address to my account")).toBeChecked();
    await user.click(await screen.findByRole("button", { name: /Place order/ }));
    await waitFor(() => expect(orderBody().saveAddress).toBe(true));
  });
});

describe("CheckoutPage with Paystack", () => {
  it("places the order, then sends the customer to Paystack with the order token", async () => {
    settings.paymentMethods = ["bank_transfer", "paystack"];
    const user = userEvent.setup();
    renderCheckout();
    await user.click(await screen.findByRole("radio", { name: /Pick up in store/ }));
    await fillDetails(user);
    await user.click(screen.getByRole("radio", { name: /Card, bank or USSD/ }));
    await user.click(await screen.findByRole("button", { name: /Continue to payment · ₦900,000/ }));

    await waitFor(() =>
      expect(leaveSite).toHaveBeenCalledWith("https://checkout.paystack.com/abc"),
    );
    expect(orderBody()).toMatchObject({ paymentMethod: "paystack" });
    const start = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/paystack"));
    expect(new Headers(start![1]!.headers).get("x-order-token")).toBe("tok123");
    expect(useCartStore.getState().lines).toEqual([]);
  });
});
