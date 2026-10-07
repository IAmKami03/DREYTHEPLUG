// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MAX_CART_LINES } from "@dtp/shared/core";
import {
  addLine,
  applyServerItems,
  cartCount,
  setLineQuantity,
  toCartItems,
  type CartLine,
} from "./cart";

const line = (variantId: string, quantity = 1, maxQuantity = 5): CartLine => ({
  productId: "p".repeat(24),
  variantId,
  quantity,
  name: "iPhone",
  slug: "iphone",
  variantLabel: "128GB",
  unitPrice: 100_00,
  maxQuantity,
});

describe("cart helpers", () => {
  it("adds new lines and combines repeats of the same variant", () => {
    let lines = addLine([], line("a", 1));
    lines = addLine(lines, line("b", 2));
    lines = addLine(lines, line("a", 2));
    expect(lines.map((l) => [l.variantId, l.quantity])).toEqual([
      ["a", 3],
      ["b", 2],
    ]);
    expect(cartCount(lines)).toBe(5);
  });

  it("never exceeds stock or the per-line maximum", () => {
    expect(addLine([line("a", 4, 5)], line("a", 4, 5))[0]!.quantity).toBe(5);
    expect(addLine([], line("a", 50, 100))[0]!.quantity).toBe(10);
    expect(setLineQuantity([line("a", 1, 3)], "a", 9)[0]!.quantity).toBe(3);
  });

  it("removes a line when its quantity goes to zero", () => {
    expect(setLineQuantity([line("a"), line("b")], "a", 0).map((l) => l.variantId)).toEqual(["b"]);
  });

  it("caps the number of lines", () => {
    const full = Array.from({ length: MAX_CART_LINES }, (_, i) => line(`v${i}`));
    expect(addLine(full, line("extra"))).toHaveLength(MAX_CART_LINES);
  });

  it("sends only ids and quantities to the server", () => {
    expect(toCartItems([line("a", 2)])).toEqual([
      { productId: "p".repeat(24), variantId: "a", quantity: 2 },
    ]);
  });

  it("applies merged server items, keeping known display data", () => {
    const merged = applyServerItems(
      [line("a", 1)],
      [
        { productId: "p".repeat(24), variantId: "a", quantity: 4 },
        { productId: "q".repeat(24), variantId: "z", quantity: 1 },
      ],
    );
    expect(merged[0]).toMatchObject({ variantId: "a", quantity: 4, name: "iPhone" });
    expect(merged[1]).toMatchObject({ variantId: "z", quantity: 1, name: "" });
  });
});
