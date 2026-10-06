import { describe, expect, it } from "vitest";
import { formatMoney, toMinorUnits } from "./money.js";

describe("formatMoney", () => {
  it("formats whole naira without decimals", () => {
    expect(formatMoney(125_000_00)).toBe("₦125,000");
  });

  it("shows kobo only when present", () => {
    expect(formatMoney(1_250_50)).toBe("₦1,250.50");
  });

  it("can force minor units", () => {
    expect(formatMoney(500_00, { showMinor: true })).toBe("₦500.00");
  });

  it("supports another currency", () => {
    expect(formatMoney(19_99, { currency: "USD", locale: "en-US" })).toBe("$19.99");
  });
});

describe("toMinorUnits", () => {
  it("rounds floating point input safely", () => {
    expect(toMinorUnits(19.99)).toBe(1999);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30);
  });
});
