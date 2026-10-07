import request from "supertest";
import { env } from "../src/config/env.js";
import { beforeEach, describe, expect, it } from "vitest";
import { ProductModel } from "../src/modules/catalog/product.model.js";
import { couponDiscount } from "../src/modules/checkout/pricing.js";
import { SettingsModel } from "../src/modules/settings/settings.model.js";
import {
  configureSettings,
  item,
  makeCoupon,
  makeProduct,
  makeZone,
  quote,
} from "./checkout-helpers.js";
import { makeApp, signedInAs } from "./helpers.js";

const app = makeApp();

beforeEach(async () => {
  await configureSettings();
});

describe("quote", () => {
  it("prices lines from live data, using the sale price", async () => {
    const p = await makeProduct([
      { price: 500_000_00, salePrice: 450_000_00, stock: 5 },
      { price: 600_000_00, stock: 5 },
    ]);
    const zone = await makeZone(300_000);
    const q = await quote(app, {
      items: [item(p, 2, 0), item(p, 1, 1)],
      deliveryMethod: "delivery",
      deliveryZoneId: zone._id.toString(),
    });
    expect(q.lines.map((l) => [l.unitPrice, l.quantity, l.lineTotal])).toEqual([
      [450_000_00, 2, 900_000_00],
      [600_000_00, 1, 600_000_00],
    ]);
    expect(q.lines[0]!.compareAtPrice).toBe(500_000_00);
    expect(q.subtotal).toBe(1_500_000_00);
    expect(q.deliveryFee).toBe(300_000);
    expect(q.total).toBe(1_500_000_00 + 300_000);
    expect(q.issues).toEqual([]);
  });

  it("merges duplicate lines and reports reduced or unavailable items", async () => {
    const p = await makeProduct([
      { price: 100_00, stock: 3 },
      { price: 100_00, stock: 0 },
    ]);
    const q = await quote(app, {
      items: [
        item(p, 2),
        item(p, 2),
        item(p, 1, 1),
        { ...item(p), variantId: "6400000000000000000000aa" },
      ],
    });
    expect(q.lines[0]).toMatchObject({ quantity: 3, available: 3 });
    expect(q.issues.map((i) => i.code).sort()).toEqual([
      "OUT_OF_STOCK",
      "QUANTITY_REDUCED",
      "UNAVAILABLE",
    ]);
    expect(q.subtotal).toBe(300_00);
  });

  it("applies percentage coupons with a cap and checks minimum spend", async () => {
    const p = await makeProduct([{ price: 300_000_00, stock: 5 }]);
    await makeCoupon({ code: "BIG10", value: 10, maxDiscount: 20_000_00, minSubtotal: 100_000_00 });
    const q = await quote(app, { items: [item(p)], couponCode: "big10" });
    expect(q.discount).toBe(20_000_00); // 10% would be 30,000; capped
    expect(q.coupon?.code).toBe("BIG10");

    const cheap = await makeProduct([{ price: 50_000_00, stock: 5 }]);
    const q2 = await quote(app, { items: [item(cheap)], couponCode: "BIG10" });
    expect(q2.discount).toBe(0);
    expect(q2.issues[0]).toMatchObject({
      code: "COUPON",
      message: expect.stringContaining("₦100,000"),
    });
  });

  it("rejects unknown, expired and used-up coupons", async () => {
    const p = await makeProduct([{ price: 100_000_00, stock: 5 }]);
    await makeCoupon({ code: "OLD", endsAt: new Date(Date.now() - 1000) });
    await makeCoupon({ code: "GONE", usageLimit: 1, usedCount: 1 });
    for (const code of ["NOPE", "OLD", "GONE"]) {
      const q = await quote(app, { items: [item(p)], couponCode: code });
      expect(q.discount).toBe(0);
      expect(q.issues[0]?.code).toBe("COUPON");
    }
  });

  it("makes delivery free above the threshold, and pickup is always free", async () => {
    await SettingsModel.updateOne({ key: "store" }, { freeDeliveryThreshold: 1_000_000_00 });
    const zone = await makeZone(500_000);
    const p = await makeProduct([{ price: 600_000_00, stock: 5 }]);
    const below = await quote(app, {
      items: [item(p)],
      deliveryMethod: "delivery",
      deliveryZoneId: zone._id.toString(),
    });
    expect(below.deliveryFee).toBe(500_000);
    expect(below.freeDeliveryRemaining).toBe(400_000_00);
    const above = await quote(app, {
      items: [item(p, 2)],
      deliveryMethod: "delivery",
      deliveryZoneId: zone._id.toString(),
    });
    expect(above.deliveryFee).toBe(0);
    const pickup = await quote(app, { items: [item(p)], deliveryMethod: "pickup" });
    expect(pickup.deliveryFee).toBe(0);
  });

  it("ignores archived products", async () => {
    const p = await makeProduct([{ price: 100_00, stock: 5 }]);
    await ProductModel.updateOne({ _id: p._id }, { status: "archived" });
    const q = await quote(app, { items: [item(p)] });
    expect(q.lines).toEqual([]);
    expect(q.issues[0]?.code).toBe("UNAVAILABLE");
  });
});

describe("coupon maths", () => {
  const base = { isActive: true, minSubtotal: 0, usedCount: 0 } as const;
  it("never discounts more than the subtotal", () => {
    expect(couponDiscount({ ...base, type: "fixed", value: 5_000_00 } as never, 3_000_00)).toEqual({
      discount: 3_000_00,
    });
  });
  it("floors percentages to whole kobo", () => {
    expect(couponDiscount({ ...base, type: "percent", value: 15 } as never, 333)).toEqual({
      discount: 49,
    });
  });
});

describe("checkout settings", () => {
  it("exposes zones and methods but never bank details before an order", async () => {
    await makeZone(300_000);
    const res = await request(app).get("/api/v1/checkout/settings");
    expect(res.status).toBe(200);
    expect(res.body.paymentMethods).toEqual(["bank_transfer"]);
    expect(res.body.zones).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain("0123456789");
  });

  it("keeps Paystack off while the server isn't set up for it, even if settings list it", async () => {
    await SettingsModel.updateOne(
      { key: "store" },
      { paymentMethods: ["bank_transfer", "paystack"] },
    );
    // Tests run with Paystack configured; switch it off for this case.
    env.paystackReady = false;
    try {
      const res = await request(app).get("/api/v1/checkout/settings");
      expect(res.body.paymentMethods).toEqual(["bank_transfer"]);
    } finally {
      env.paystackReady = true;
    }
  });
});

describe("saved cart", () => {
  it("merges the guest cart into the saved cart on sign-in", async () => {
    const p = await makeProduct([
      { price: 100_00, stock: 50 },
      { price: 200_00, stock: 50 },
    ]);
    const agent = await signedInAs(app);
    await agent.put("/api/v1/cart").send({ items: [item(p, 2, 0)] });
    const merged = await agent
      .post("/api/v1/cart/merge")
      .send({ items: [item(p, 3, 0), item(p, 1, 1)] });
    expect(merged.body.items).toEqual([item(p, 5, 0), item(p, 1, 1)]);
    const saved = await agent.get("/api/v1/cart");
    expect(saved.body.items).toHaveLength(2);
  });

  it("requires sign-in", async () => {
    expect((await request(app).get("/api/v1/cart")).status).toBe(401);
  });
});
