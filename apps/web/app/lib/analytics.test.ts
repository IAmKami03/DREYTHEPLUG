import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The module reads its IDs when imported, so each test imports a fresh copy.
async function freshAnalytics() {
  vi.resetModules();
  vi.stubEnv("VITE_GA4_ID", "G-TEST123");
  vi.stubEnv("VITE_META_PIXEL_ID", "1234567890");
  return import("./analytics");
}

const item = { id: "p1", name: "Pixel 9", price: 900_000_00, quantity: 1 };
/** dataLayer holds gtag's `arguments` objects; turn them into arrays. */
const calls = () => (window.dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>));
const fbqQueue = () =>
  ((window.fbq as unknown as { queue?: ArrayLike<unknown>[] })?.queue ?? []).map((a) =>
    Array.from(a),
  );

beforeEach(() => {
  localStorage.clear();
  delete window.dataLayer;
  delete window.gtag;
  delete window.fbq;
  delete window._fbq;
  document.head.querySelectorAll("script").forEach((s) => s.remove());
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("analytics", () => {
  it("loads nothing and sends nothing without consent", async () => {
    const a = await freshAnalytics();
    a.initAnalytics();
    a.trackViewItem(item, "NGN");
    expect(window.gtag).toBeUndefined();
    expect(window.fbq).toBeUndefined();
    expect(document.head.querySelector("script")).toBeNull();
  });

  it("stays off after the visitor declines", async () => {
    const a = await freshAnalytics();
    a.setConsent("denied");
    a.trackAddToCart(item, "NGN");
    expect(window.gtag).toBeUndefined();
    expect(a.storedConsent()).toBe("denied");
  });

  it("loads GA4 and the Pixel after consent, and sends ecommerce events", async () => {
    const a = await freshAnalytics();
    a.setConsent("granted");
    const srcs = [...document.head.querySelectorAll("script")].map((s) => s.src);
    expect(srcs).toEqual([
      "https://www.googletagmanager.com/gtag/js?id=G-TEST123",
      "https://connect.facebook.net/en_US/fbevents.js",
    ]);

    a.trackAddToCart(item, "NGN");
    const event = calls().find((c) => c[0] === "event" && c[1] === "add_to_cart");
    expect(event?.[2]).toMatchObject({
      currency: "NGN",
      value: 900_000,
      items: [{ item_id: "p1", item_name: "Pixel 9", price: 900_000, quantity: 1 }],
    });
    expect(fbqQueue()).toContainEqual([
      "track",
      "AddToCart",
      expect.objectContaining({ value: 900_000, currency: "NGN" }),
    ]);
  });

  it("reports each purchase once per browser", async () => {
    const a = await freshAnalytics();
    a.setConsent("granted");
    const order = { reference: "DTP-24A7K9", total: 903_000_00, items: [item] };
    a.trackPurchase(order, "NGN");
    a.trackPurchase(order, "NGN");
    const purchases = calls().filter((c) => c[0] === "event" && c[1] === "purchase");
    expect(purchases).toHaveLength(1);
    expect(purchases[0]?.[2]).toMatchObject({ transaction_id: "DTP-24A7K9", value: 903_000 });
  });

  it("remembers consent on the next visit", async () => {
    localStorage.setItem("dtp-consent", "granted");
    const a = await freshAnalytics();
    a.initAnalytics();
    expect(typeof window.gtag).toBe("function");
  });
});
