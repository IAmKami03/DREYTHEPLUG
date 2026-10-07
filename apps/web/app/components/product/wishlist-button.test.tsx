import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductSummary, PublicUser } from "@dtp/shared";
import { WishlistButton } from "./wishlist-button";

const product: ProductSummary = {
  id: "a".repeat(24),
  slug: "pixel-9",
  name: "Pixel 9",
  brand: { id: "b".repeat(24), name: "Google", slug: "google" },
  category: { id: "c".repeat(24), name: "Phones", slug: "phones" },
  condition: "new",
  minPrice: 900_000_00,
  inStock: true,
  featured: false,
  ratingAvg: 0,
  ratingCount: 0,
};

const user: PublicUser = {
  id: "d".repeat(24),
  name: "Ada",
  email: "ada@example.com",
  role: "customer",
  createdAt: "2026-01-01T00:00:00Z",
};

const json = (status: number, body?: unknown) =>
  body === undefined
    ? new Response(null, { status })
    : new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });

let signedIn = false;
let saved: ProductSummary[] = [];
const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
  if (url.endsWith("/auth/me"))
    return signedIn
      ? json(200, { user })
      : json(401, { error: { code: "UNAUTHORIZED", message: "x" } });
  if (url.endsWith("/auth/refresh"))
    return json(401, { error: { code: "UNAUTHORIZED", message: "x" } });
  if (url.endsWith("/account/wishlist")) return json(200, { items: saved });
  if (url.includes("/account/wishlist/")) {
    saved = init?.method === "DELETE" ? [] : [product];
    return json(204);
  }
  throw new Error(`unexpected ${url}`);
});

function renderButton() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/product/pixel-9", element: <WishlistButton product={product} /> },
      { path: "/sign-in", element: <p>Sign in page</p> },
    ],
    { initialEntries: ["/product/pixel-9"] },
  );
  render(
    <QueryClientProvider client={qc}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  signedIn = false;
  saved = [];
});

afterEach(() => vi.unstubAllGlobals());

describe("WishlistButton", () => {
  it("sends guests to sign in and back", async () => {
    const router = renderButton();
    const button = screen.getByRole("button", { name: "Save Pixel 9 to wishlist" });
    // Wait until we know they're a guest.
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith("/auth/me"))).toBe(true),
    );
    await userEvent.setup().click(button);
    await waitFor(() => expect(router.state.location.pathname).toBe("/sign-in"));
    expect(router.state.location.search).toBe("?redirect=%2Fproduct%2Fpixel-9");
  });

  it("saves and unsaves for signed-in customers", async () => {
    signedIn = true;
    const u = userEvent.setup();
    renderButton();
    const button = await screen.findByRole("button", { name: "Save Pixel 9 to wishlist" });
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/account/wishlist"))).toBe(
        true,
      ),
    );
    expect(button).toHaveAttribute("aria-pressed", "false");

    await u.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"));
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/account/wishlist/${product.id}`),
      expect.objectContaining({ method: "PUT" }),
    );

    await u.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "false"));
  });
});
