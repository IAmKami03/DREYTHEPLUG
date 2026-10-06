// @vitest-environment node
import { describe, expect, it } from "vitest";
import { formatPrice } from "./money";
import { safeRedirect } from "./redirect";
import { whatsappLink } from "./site";

describe("whatsappLink", () => {
  it("strips formatting from the number and encodes the message", () => {
    expect(whatsappLink("+234 800 000-0000", "Hi, is the iPhone 15 available?")).toBe(
      "https://wa.me/2348000000000?text=Hi%2C%20is%20the%20iPhone%2015%20available%3F",
    );
  });

  it("omits the text parameter when there is no message", () => {
    expect(whatsappLink("2348000000000")).toBe("https://wa.me/2348000000000");
  });
});

describe("safeRedirect", () => {
  it("allows relative paths", () => {
    expect(safeRedirect("/checkout?step=2")).toBe("/checkout?step=2");
  });

  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "", null])(
    "falls back for %s",
    (target) => {
      expect(safeRedirect(target)).toBe("/account");
    },
  );
});

describe("formatPrice", () => {
  it("uses the store currency (NGN by default)", () => {
    expect(formatPrice(450_000_00)).toBe("₦450,000");
  });
});
