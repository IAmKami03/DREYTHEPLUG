// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { OrderEvent } from "@dtp/shared";
import { orderProgress } from "./order-progress";

const placed: OrderEvent = {
  type: "placed",
  status: "awaiting_payment",
  message: "",
  at: "2026-10-01T10:00:00Z",
};
const paid: OrderEvent = {
  type: "payment",
  status: "paid",
  message: "",
  at: "2026-10-01T12:00:00Z",
};

describe("orderProgress", () => {
  it("waits for a bank transfer after placing", () => {
    const p = orderProgress({
      deliveryMethod: "delivery",
      paymentMethod: "bank_transfer",
      paymentStatus: "awaiting_payment",
      fulfilmentStatus: "pending",
      history: [placed],
    });
    expect(p.steps.map((s) => s.state)).toEqual(["done", "current", "upcoming", "upcoming"]);
    expect(p.steps[0]?.at).toBe(placed.at);
    expect(p.steps[1]?.hint).toBe("Waiting for your bank transfer");
    expect(p.stopped).toBeUndefined();
  });

  it("uses pickup wording and shows the packing step after payment", () => {
    const p = orderProgress({
      deliveryMethod: "pickup",
      paymentMethod: "bank_transfer",
      paymentStatus: "paid",
      fulfilmentStatus: "processing",
      history: [placed, paid],
    });
    expect(p.steps.map((s) => s.label)).toEqual([
      "Order placed",
      "Payment confirmed",
      "Ready for pickup",
      "Collected",
    ]);
    expect(p.steps[2]).toMatchObject({ state: "current", hint: "We're getting your order ready" });
  });

  it("stops when the payment window passes", () => {
    const p = orderProgress({
      deliveryMethod: "delivery",
      paymentMethod: "bank_transfer",
      paymentStatus: "expired",
      fulfilmentStatus: "cancelled",
      history: [placed],
    });
    expect(p.stopped).toMatch(/payment wasn't received/);
    expect(p.steps.some((s) => s.state === "current")).toBe(false);
  });

  it("marks every step done once delivered", () => {
    const p = orderProgress({
      deliveryMethod: "delivery",
      paymentMethod: "bank_transfer",
      paymentStatus: "paid",
      fulfilmentStatus: "delivered",
      history: [placed, paid],
    });
    expect(p.steps.every((s) => s.state === "done")).toBe(true);
  });
});
