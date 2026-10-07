import { describe, expect, it } from "vitest";
import { fulfilmentUpdateSchema, storeSettingsSchema } from "./admin.js";
import { fulfilmentLabel, nextFulfilmentSteps } from "./constants.js";

const paid = { paymentStatus: "paid" as const };

describe("nextFulfilmentSteps", () => {
  it("only moves paid orders", () => {
    expect(
      nextFulfilmentSteps({
        deliveryMethod: "delivery",
        paymentStatus: "awaiting_payment",
        fulfilmentStatus: "pending",
      }),
    ).toEqual([]);
  });

  it("ships delivery orders and readies pickup orders", () => {
    expect(
      nextFulfilmentSteps({ ...paid, deliveryMethod: "delivery", fulfilmentStatus: "processing" }),
    ).toEqual(["shipped", "delivered"]);
    expect(
      nextFulfilmentSteps({ ...paid, deliveryMethod: "pickup", fulfilmentStatus: "processing" }),
    ).toEqual(["ready_for_pickup", "delivered"]);
    expect(
      nextFulfilmentSteps({ ...paid, deliveryMethod: "delivery", fulfilmentStatus: "shipped" }),
    ).toEqual(["delivered"]);
    expect(
      nextFulfilmentSteps({ ...paid, deliveryMethod: "delivery", fulfilmentStatus: "delivered" }),
    ).toEqual([]);
  });

  it("calls delivered pickup orders collected", () => {
    expect(fulfilmentLabel("delivered", "pickup")).toBe("Collected");
    expect(fulfilmentLabel("delivered", "delivery")).toBe("Delivered");
  });
});

describe("fulfilmentUpdateSchema", () => {
  it("needs a courier to ship, and drops empty optional fields", () => {
    expect(fulfilmentUpdateSchema.safeParse({ status: "shipped" }).success).toBe(false);
    const r = fulfilmentUpdateSchema.parse({
      status: "shipped",
      carrier: " GIG Logistics ",
      trackingNumber: "",
      trackingUrl: "",
    });
    expect(r).toEqual({ status: "shipped", carrier: "GIG Logistics" });
  });
});

describe("storeSettingsSchema", () => {
  const valid = {
    business: {
      name: "Dreytheplug",
      address: "1 Computer Village, Ikeja",
      phone: "+234 801 234 5678",
      email: "Hello@Dreytheplug.com",
      whatsapp: "+234 801 234 5678",
    },
    bankAccounts: [
      { bankName: "GTBank", accountName: "Dreytheplug Ltd", accountNumber: "0123456789" },
    ],
    paymentMethods: ["bank_transfer", "bank_transfer"],
    transferWindowHours: 24,
    freeDeliveryThreshold: null,
    pickup: { enabled: true, address: "1 Computer Village", hours: "9–6" },
    orderAlertEmails: ["a@example.com", "A@example.com"],
  };

  it("normalises phone numbers, emails and duplicates", () => {
    const r = storeSettingsSchema.parse(valid);
    expect(r.business.whatsapp).toBe("2348012345678");
    expect(r.business.email).toBe("hello@dreytheplug.com");
    expect(r.paymentMethods).toEqual(["bank_transfer"]);
    expect(r.orderAlertEmails).toEqual(["a@example.com"]);
  });

  it("rejects bad account numbers and an empty payment method list", () => {
    const r = storeSettingsSchema.safeParse({
      ...valid,
      bankAccounts: [{ ...valid.bankAccounts[0], accountNumber: "12345" }],
      paymentMethods: [],
    });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path.join("."));
    expect(paths).toContain("bankAccounts.0.accountNumber");
    expect(paths).toContain("paymentMethods");
  });
});
