import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ORDER_REFERENCE_PATTERN } from "@dtp/shared";
import { flushBackground } from "../src/lib/background.js";
import { CouponModel } from "../src/modules/checkout/coupon.model.js";
import { testOutbox } from "../src/modules/email/mailer.js";
import { OrderModel } from "../src/modules/orders/order.model.js";
import type * as ProofStorage from "../src/modules/uploads/proof-storage.js";
import { storeTransferProof } from "../src/modules/uploads/proof-storage.js";
import {
  PNG,
  address,
  configureSettings,
  item,
  makeCoupon,
  makeProduct,
  makeZone,
  placeOrder,
  stockOf,
} from "./checkout-helpers.js";
import { ORIGIN, makeApp, signedInAs } from "./helpers.js";

// Cloudinary isn't reachable in tests: keep the real file sniffing, fake the storage.
vi.mock("../src/modules/uploads/proof-storage.js", async (importOriginal) => ({
  ...(await importOriginal<typeof ProofStorage>()),
  storeTransferProof: vi.fn(async (_buf: Buffer, type: string, ref: string) => ({
    publicId: `dreytheplug/transfer-proofs/${ref}`,
    resourceType: "image",
    format: type === "application/pdf" ? "pdf" : "png",
  })),
}));

const app = makeApp();
const JOBS = "test-jobs-secret-at-least-24-chars";

const emails = (tag: string) => testOutbox.filter((m) => m.tags?.includes(tag));

async function setup(stock = 5) {
  const product = await makeProduct([{ price: 450_000_00, stock }], "iPhone Test");
  const zone = await makeZone(300_000);
  return {
    product,
    zone,
    delivery: { deliveryMethod: "delivery" as const, deliveryZoneId: zone._id.toString(), address },
  };
}

async function staffAgent() {
  return signedInAs(app, "staff");
}

beforeEach(async () => {
  await configureSettings();
  vi.mocked(storeTransferProof).mockClear();
});

describe("placing an order (bank transfer)", () => {
  it("creates the order, reserves stock and emails payment instructions", async () => {
    const { product, delivery } = await setup(5);
    const res = await placeOrder(app, { items: [item(product, 2)], ...delivery });
    expect(res.status).toBe(201);
    const { order, accessToken, bankAccounts } = res.body;

    expect(order.reference).toMatch(ORDER_REFERENCE_PATTERN);
    expect(order).toMatchObject({
      paymentStatus: "awaiting_payment",
      fulfilmentStatus: "pending",
      subtotal: 900_000_00,
      deliveryFee: 300_000,
      total: 900_000_00 + 300_000,
    });
    expect(order.items[0]).toMatchObject({
      name: "iPhone Test",
      unitPrice: 450_000_00,
      quantity: 2,
    });
    expect(accessToken).toHaveLength(48);
    expect(bankAccounts[0].accountNumber).toBe("0123456789");

    // Payment window: 24 hours by default.
    const hours = (new Date(order.expiresAt!).getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);

    expect(await stockOf(product._id)).toMatchObject({ variant: 3, total: 3 });

    await flushBackground();
    const received = emails("order-received")[0]!;
    expect(received.to).toEqual({ email: "chidi@example.com", name: "Chidi Okafor" });
    expect(received.html).toContain(order.reference);
    expect(received.html).toContain("0123456789");
    expect(received.html).toContain("₦903,000");
    expect(received.text).toContain(`token=${accessToken}`);
    expect(emails("admin-new-order")[0]!.to).toEqual([{ email: "alerts@dreytheplug.test" }]);
  });

  it("doesn't store the access token itself", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    const stored = await OrderModel.findById(body.order.id).select("+accessTokenHash").lean();
    expect(stored?.accessTokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored?.accessTokenHash).not.toBe(body.accessToken);
  });

  it("requires a delivery area and address for delivery", async () => {
    const { product } = await setup();
    const res = await placeOrder(app, { items: [item(product)], deliveryMethod: "delivery" });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual(
      expect.arrayContaining(["deliveryZoneId", "address.line1"]),
    );
  });

  it("supports in-store pickup with no fee", async () => {
    const { product } = await setup();
    const res = await placeOrder(app, { items: [item(product)], deliveryMethod: "pickup" });
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({
      deliveryMethod: "pickup",
      deliveryFee: 0,
      total: 450_000_00,
    });
  });

  it("refuses when the total changed since the customer saw it", async () => {
    const { product, delivery } = await setup();
    const res = await request(app)
      .post("/api/v1/orders")
      .set("Origin", ORIGIN)
      .send({
        items: [item(product)],
        customer: { name: "A B", email: "a@b.co", phone: "08030000000" },
        paymentMethod: "bank_transfer",
        expectedTotal: 1,
        ...delivery,
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("PRICE_CHANGED");
    expect(await stockOf(product._id)).toMatchObject({ variant: 5 });
  });

  it("refuses unavailable payment methods", async () => {
    const { product, delivery } = await setup();
    const res = await placeOrder(app, {
      items: [item(product)],
      ...delivery,
      paymentMethod: "paystack",
    });
    expect(res.status).toBe(400);
  });

  it("links orders to signed-in customers and clears their saved cart", async () => {
    const { product, delivery } = await setup();
    const agent = await signedInAs(app);
    await agent.put("/api/v1/cart").send({ items: [item(product)] });
    const res = await placeOrder(app, { items: [item(product)], ...delivery }, agent);
    expect(res.status).toBe(201);
    expect((await agent.get("/api/v1/cart")).body.items).toEqual([]);
    const mine = await agent.get("/api/v1/orders/mine");
    expect(mine.body.items.map((o: { id: string }) => o.id)).toEqual([res.body.order.id]);
    // The owner can view it without the token.
    expect((await agent.get(`/api/v1/orders/${res.body.order.reference}`)).status).toBe(200);
  });
});

describe("stock reservation", () => {
  it("never oversells: 6 customers race for 2 units", async () => {
    const { product, delivery } = await setup(2);
    const results = await Promise.all(
      Array.from({ length: 6 }, () => placeOrder(app, { items: [item(product)], ...delivery })),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(2);
    // Losers see either the stock conflict or the cart-changed check.
    expect(statuses.filter((s) => s === 409)).toHaveLength(4);
    expect(await stockOf(product._id)).toMatchObject({ variant: 0, total: 0 });
    expect(await OrderModel.countDocuments()).toBe(2);
  });

  it("rolls back every line when one line can't be reserved", async () => {
    const a = await makeProduct([{ price: 100_00, stock: 5 }], "Charger");
    const b = await makeProduct([{ price: 200_00, stock: 1 }], "Cable");
    const zone = await makeZone();
    // Quote while stock is there, then someone else buys the last cable.
    const items = [item(a, 2), item(b, 1)];
    const first = await placeOrder(app, { items: [item(b, 1)], deliveryMethod: "pickup" });
    expect(first.status).toBe(201);
    const res = await request(app)
      .post("/api/v1/orders")
      .set("Origin", ORIGIN)
      .send({
        items,
        customer: { name: "A B", email: "a@b.co", phone: "08030000000" },
        paymentMethod: "bank_transfer",
        deliveryMethod: "delivery",
        deliveryZoneId: zone._id.toString(),
        address,
        expectedTotal: 2 * 100_00 + 200_00 + 300_000,
      });
    expect(res.status).toBe(409);
    expect(await stockOf(a._id)).toMatchObject({ variant: 5, total: 5 });
  });

  it("claims limited coupons atomically", async () => {
    const { product, delivery } = await setup(10);
    await makeCoupon({ code: "ONCE", type: "fixed", value: 10_000_00, usageLimit: 1 });
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        placeOrder(app, { items: [item(product)], ...delivery, couponCode: "ONCE" }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect((await CouponModel.findOne({ code: "ONCE" }))?.usedCount).toBe(1);
    expect(await stockOf(product._id)).toMatchObject({ variant: 9 });
  });
});

describe("viewing an order", () => {
  it("works with the access token, and hides the order from everyone else", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    const ref = body.order.reference;

    const ok = await request(app)
      .get(`/api/v1/orders/${ref}`)
      .set("x-order-token", body.accessToken);
    expect(ok.status).toBe(200);
    expect(ok.body.bankAccounts[0].bankName).toBe("Test Bank");
    expect(ok.headers["cache-control"]).toBe("no-store");

    expect((await request(app).get(`/api/v1/orders/${ref}?token=${body.accessToken}`)).status).toBe(
      200,
    );
    expect((await request(app).get(`/api/v1/orders/${ref}`)).status).toBe(404);
    expect(
      (await request(app).get(`/api/v1/orders/${ref}`).set("x-order-token", "x".repeat(48))).status,
    ).toBe(404);
    const stranger = await signedInAs(app);
    expect((await stranger.get(`/api/v1/orders/${ref}`)).status).toBe(404);
    expect((await request(app).get("/api/v1/orders/not-a-ref")).status).toBe(400);
  });
});

describe("transfer proof upload", () => {
  it("accepts an image, marks proof received and alerts staff", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    await flushBackground();
    testOutbox.length = 0;

    const res = await request(app)
      .post(`/api/v1/orders/${body.order.reference}/transfer-proof`)
      .set("Origin", ORIGIN)
      .set("x-order-token", body.accessToken)
      .attach("file", PNG, { filename: "receipt.png", contentType: "image/png" });
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({
      paymentStatus: "proof_uploaded",
      hasTransferProof: true,
    });
    expect(storeTransferProof).toHaveBeenCalledWith(
      expect.any(Buffer),
      "image/png",
      body.order.reference,
    );

    await flushBackground();
    expect(emails("admin-proof-uploaded")).toHaveLength(1);
  });

  it("checks the real file type, not the name", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    const res = await request(app)
      .post(`/api/v1/orders/${body.order.reference}/transfer-proof`)
      .set("Origin", ORIGIN)
      .set("x-order-token", body.accessToken)
      .attach("file", Buffer.from("<script>alert(1)</script>"), {
        filename: "receipt.png",
        contentType: "image/png",
      });
    expect(res.status).toBe(415);
    expect(storeTransferProof).not.toHaveBeenCalled();
  });

  it("rejects files over 5 MB", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 + 10)]);
    const res = await request(app)
      .post(`/api/v1/orders/${body.order.reference}/transfer-proof`)
      .set("Origin", ORIGIN)
      .set("x-order-token", body.accessToken)
      .attach("file", big, { filename: "big.png", contentType: "image/png" });
    expect(res.status).toBe(413);
  });

  it("refuses uploads without access", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    const res = await request(app)
      .post(`/api/v1/orders/${body.order.reference}/transfer-proof`)
      .set("Origin", ORIGIN)
      .attach("file", PNG, { filename: "r.png", contentType: "image/png" });
    expect(res.status).toBe(404);
    expect(storeTransferProof).not.toHaveBeenCalled();
  });
});

describe("confirming a bank transfer", () => {
  it("marks paid, issues a receipt and emails it; only once", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product, 2)], ...delivery });
    await flushBackground();
    testOutbox.length = 0;
    const staff = await staffAgent();

    const res = await staff
      .post(`/api/v1/admin/orders/${body.order.id}/confirm-payment`)
      .send({ note: "Seen in GTBank app" });
    expect(res.status).toBe(200);
    const year = new Date().getFullYear();
    expect(res.body).toMatchObject({
      paymentStatus: "paid",
      fulfilmentStatus: "processing",
      receiptNumber: `RCP-${year}-000001`,
    });
    expect(res.body.expiresAt).toBeUndefined();
    expect(res.body.history.at(-1)).toMatchObject({
      status: "paid",
      by: expect.stringContaining("Test staff"),
    });
    expect(await stockOf(product._id)).toMatchObject({ variant: 3, sales: 2 });

    await flushBackground();
    const confirmed = emails("payment-confirmed");
    expect(confirmed).toHaveLength(1);
    const pdf = Buffer.from(confirmed[0]!.attachments![0]!.content, "base64");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(confirmed[0]!.attachments![0]!.name).toBe(`RCP-${year}-000001.pdf`);

    // Second confirmation is a no-op: no new receipt, no second email.
    const again = await staff
      .post(`/api/v1/admin/orders/${body.order.id}/confirm-payment`)
      .send({});
    expect(again.body.receiptNumber).toBe(`RCP-${year}-000001`);
    await flushBackground();
    expect(emails("payment-confirmed")).toHaveLength(1);
  });

  it("numbers receipts sequentially", async () => {
    const { product, delivery } = await setup();
    const staff = await staffAgent();
    const numbers = [];
    for (let i = 0; i < 2; i++) {
      const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
      numbers.push(
        (await staff.post(`/api/v1/admin/orders/${body.order.id}/confirm-payment`).send({})).body
          .receiptNumber,
      );
    }
    const year = new Date().getFullYear();
    expect(numbers).toEqual([`RCP-${year}-000001`, `RCP-${year}-000002`]);
  });

  it("lets the customer download the receipt once paid", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    const url = `/api/v1/orders/${body.order.reference}/receipt.pdf`;
    expect((await request(app).get(url).set("x-order-token", body.accessToken)).status).toBe(400);

    await (
      await staffAgent()
    )
      .post(`/api/v1/admin/orders/${body.order.id}/confirm-payment`)
      .send({});
    const pdf = await request(app).get(url).set("x-order-token", body.accessToken).buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.headers["content-disposition"]).toContain("RCP-");
    expect((await request(app).get(url)).status).toBe(404);
  });

  it("is staff-only", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    const customerAgent = await signedInAs(app);
    expect(
      (await customerAgent.post(`/api/v1/admin/orders/${body.order.id}/confirm-payment`).send({}))
        .status,
    ).toBe(403);
    expect((await customerAgent.get("/api/v1/admin/orders")).status).toBe(403);
  });
});

describe("expiry of unpaid transfers", () => {
  async function overdueOrder(couponCode?: string) {
    const { product, delivery } = await setup(5);
    const { body } = await placeOrder(app, {
      items: [item(product, 2)],
      ...delivery,
      ...(couponCode ? { couponCode } : {}),
    });
    await OrderModel.updateOne(
      { _id: body.order.id },
      { expiresAt: new Date(Date.now() - 60_000) },
    );
    return { product, body };
  }

  it("expires lazily when the order is viewed, returning stock and coupon use", async () => {
    await makeCoupon({ code: "LIMITED", type: "fixed", value: 1_000_00, usageLimit: 5 });
    const { product, body } = await overdueOrder("LIMITED");
    expect(await stockOf(product._id)).toMatchObject({ variant: 3 });
    expect((await CouponModel.findOne({ code: "LIMITED" }))?.usedCount).toBe(1);

    const res = await request(app)
      .get(`/api/v1/orders/${body.order.reference}`)
      .set("x-order-token", body.accessToken);
    expect(res.body.order).toMatchObject({
      paymentStatus: "expired",
      fulfilmentStatus: "cancelled",
    });
    expect(res.body.bankAccounts).toBeUndefined();
    expect(await stockOf(product._id)).toMatchObject({ variant: 5, total: 5 });
    expect((await CouponModel.findOne({ code: "LIMITED" }))?.usedCount).toBe(0);

    await flushBackground();
    expect(emails("order-cancelled")).toHaveLength(1);
  });

  it("expires via the protected job endpoint, and never releases stock twice", async () => {
    const { product, body } = await overdueOrder();
    expect((await request(app).post("/api/v1/jobs/expire-orders")).status).toBe(401);
    expect(
      (await request(app).post("/api/v1/jobs/expire-orders").set("x-jobs-secret", "wrong")).status,
    ).toBe(401);

    const [a, b] = await Promise.all([
      request(app).post("/api/v1/jobs/expire-orders").set("x-jobs-secret", JOBS),
      request(app).post("/api/v1/jobs/expire-orders").set("x-jobs-secret", JOBS),
    ]);
    expect(a.body.expired + b.body.expired).toBe(1);
    expect(await stockOf(product._id)).toMatchObject({ variant: 5 });
    // And reading it afterwards changes nothing.
    await request(app)
      .get(`/api/v1/orders/${body.order.reference}`)
      .set("x-order-token", body.accessToken);
    expect(await stockOf(product._id)).toMatchObject({ variant: 5 });
  });

  it("leaves orders with an uploaded proof for staff to review", async () => {
    const { body } = await overdueOrder();
    await OrderModel.updateOne({ _id: body.order.id }, { paymentStatus: "proof_uploaded" });
    const res = await request(app).post("/api/v1/jobs/expire-orders").set("x-jobs-secret", JOBS);
    expect(res.body.expired).toBe(0);
  });

  it("accepts a late payment on an expired order if the stock is still there", async () => {
    const { product, body } = await overdueOrder();
    await request(app).post("/api/v1/jobs/expire-orders").set("x-jobs-secret", JOBS);
    expect(await stockOf(product._id)).toMatchObject({ variant: 5 });

    const res = await (
      await staffAgent()
    )
      .post(`/api/v1/admin/orders/${body.order.id}/confirm-payment`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.paymentStatus).toBe("paid");
    expect(await stockOf(product._id)).toMatchObject({ variant: 3 });
  });
});

describe("admin cancellation", () => {
  it("cancels unpaid orders and returns stock; paid orders need a refund", async () => {
    const { product, delivery } = await setup();
    const staff = await staffAgent();
    const { body } = await placeOrder(app, { items: [item(product, 2)], ...delivery });
    const res = await staff
      .post(`/api/v1/admin/orders/${body.order.id}/cancel`)
      .send({ reason: "Customer asked to cancel" });
    expect(res.body).toMatchObject({ fulfilmentStatus: "cancelled", paymentStatus: "failed" });
    expect(await stockOf(product._id)).toMatchObject({ variant: 5 });

    const { body: paid } = await placeOrder(app, { items: [item(product)], ...delivery });
    await staff.post(`/api/v1/admin/orders/${paid.order.id}/confirm-payment`).send({});
    expect(
      (
        await staff
          .post(`/api/v1/admin/orders/${paid.order.id}/cancel`)
          .send({ reason: "Changed mind" })
      ).status,
    ).toBe(409);
  });

  it("lists and searches orders", async () => {
    const { product, delivery } = await setup();
    const { body } = await placeOrder(app, { items: [item(product)], ...delivery });
    const staff = await staffAgent();
    const list = await staff.get(`/api/v1/admin/orders?q=${body.order.reference}`);
    expect(list.body.total).toBe(1);
    const byStatus = await staff.get("/api/v1/admin/orders?paymentStatus=paid");
    expect(byStatus.body.total).toBe(0);
  });
});

describe("delivery zones and coupons admin", () => {
  it("creates and validates coupons", async () => {
    const staff = await staffAgent();
    const ok = await staff
      .post("/api/v1/admin/coupons")
      .send({ code: "xmas25", type: "percent", value: 25 });
    expect(ok.status).toBe(201);
    expect(ok.body.code).toBe("XMAS25");
    expect(
      (await staff.post("/api/v1/admin/coupons").send({ code: "XMAS25", type: "fixed", value: 1 }))
        .status,
    ).toBe(409);
    const bad = await staff
      .post("/api/v1/admin/coupons")
      .send({ code: "HALF", type: "percent", value: 150 });
    expect(bad.body.error.fields.value).toBeDefined();
  });

  it("manages delivery zones", async () => {
    const staff = await staffAgent();
    const z = await staff
      .post("/api/v1/admin/delivery-zones")
      .send({ name: "Port Harcourt", fee: 700_000, eta: "3 days" });
    expect(z.status).toBe(201);
    const upd = await staff
      .put(`/api/v1/admin/delivery-zones/${z.body.id}`)
      .send({ name: "Port Harcourt", fee: 750_000, isActive: false });
    expect(upd.body).toMatchObject({ fee: 750_000, isActive: false });
    const pub = await request(app).get("/api/v1/checkout/settings");
    expect(pub.body.zones.map((x: { name: string }) => x.name)).not.toContain("Port Harcourt");
  });
});
