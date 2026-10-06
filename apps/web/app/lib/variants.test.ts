// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Variant } from "@dtp/shared";
import {
  choose,
  findVariant,
  initialVariant,
  optionState,
  optionsFor,
  selectionOf,
} from "./variants";

const v = (
  sku: string,
  storage: string,
  colour: string,
  price: number,
  stock: number,
  salePrice?: number,
): Variant => ({
  id: sku,
  sku,
  storage,
  ram: "8GB",
  colour,
  price,
  ...(salePrice ? { salePrice } : {}),
  stock,
  isActive: true,
});

// 512GB only exists in Blue; 256GB Black is sold out.
const variants = [
  v("256-NAT", "256GB", "Natural", 1000, 4),
  v("256-BLK", "256GB", "Black", 1000, 0),
  v("512-BLU", "512GB", "Blue", 1400, 2, 1300),
];

describe("variant selection", () => {
  it("lists the option dimensions and values, skipping ones with a single shared value", () => {
    expect(optionsFor(variants)).toEqual([
      { dimension: "storage", values: ["256GB", "512GB"] },
      { dimension: "ram", values: ["8GB"] },
      { dimension: "colour", values: ["Natural", "Black", "Blue"] },
    ]);
  });

  it("starts on the requested SKU, else the cheapest in-stock variant", () => {
    expect(initialVariant(variants, "512-BLU")?.sku).toBe("512-BLU");
    expect(initialVariant(variants, "nope")?.sku).toBe("256-NAT");
    expect(initialVariant([variants[1]!])?.sku).toBe("256-BLK"); // nothing in stock: first
  });

  it("keeps other choices when the combination exists", () => {
    const current = selectionOf(variants[0]); // 256 Natural
    expect(choose(variants, current, "colour", "Black")?.sku).toBe("256-BLK");
  });

  it("jumps to a valid variant when the combination doesn't exist", () => {
    const current = selectionOf(variants[0]); // 256 Natural
    expect(choose(variants, current, "storage", "512GB")?.sku).toBe("512-BLU");
  });

  it("marks options as available, out of stock or unavailable", () => {
    const current = selectionOf(variants[0]);
    expect(optionState(variants, current, "colour", "Natural")).toBe("available");
    expect(optionState(variants, current, "colour", "Black")).toBe("out_of_stock");
    expect(optionState(variants, current, "colour", "Blue")).toBe("unavailable");
  });

  it("finds a variant by full selection", () => {
    expect(findVariant(variants, { storage: "512GB", colour: "Blue" })?.sku).toBe("512-BLU");
    expect(findVariant(variants, { storage: "512GB", colour: "Black" })).toBeUndefined();
  });
});
