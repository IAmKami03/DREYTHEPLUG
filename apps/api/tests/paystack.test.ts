import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startFakePaystack, type FakePaystack } from "../src/dev/fake-paystack.js";
import { flushBackground } from "../src/lib/background.js";
import { testOutbox } from "../src/modules/email/mailer.js";
import { OrderModel } from "../src/modules/orders/order.model.js";
import { PaymentEventModel } from "../src/modules/payments/payment-event.model.js";
import { ProductModel } from "../src/modules/catalog/product.model.js";
import { configureSettings, item, makeProduct, placeOrder, stockOf } from "./checkout-helpers.js";
import { ORIGIN, makeApp, signedInAs } from "./helpers.js";

const app = makeApp();
const JOBS = "test-jobs-secret-at-least-24-chars";
const emails = (tag: string) => testOutbox.filter((m) => m.tags?.includes(tag));
let fake: FakePaystack;

beforeAll(async () => {
  fake = await startFakePaystack({
    port: 4799,
    secretKey: "sk_test_fake_key_for_automated_tests",
  });
});
afterAll(() => fake.close());

beforeEach(async () => {
  await configureSettings({ paymentMethods: ["bank_transfer", "paystack"] });
});

/** Places a card order for 2 units (of 3 in stock) and starts a Paystack payment. */
async function cardOrder(stock = 3) {
  const product = await makeProduct([{ price: 200_000_00, stock }], "Pixel Test");
  const placed = await placeOrder(app, {
    items: [item(product, 2)],
    deliveryMethod: "pickup",
    paymentMethod: "paystack",
  });
  expect(placed.status).toBe(201);
  const { order, accessToken } = placed.body;
  const start = await request(app)
    .post(`/api/v1/orders/${order.reference}/paystack`)
    .set("Origin", ORIGIN)
    .set("x-order-token", accessToken);
  expect(start.status).toBe(200);
  const url = start.body.authorizationUrl as string;
  const reference = decodeURIComponent(url.split("/checkout/")[1]!);
  return { product, order, accessToken, reference, url };
}

function webhook(payload: unknown, signature?: string) {
  const signed = fake.signed(payload);
  return request(app)
    .post("/api/v1/payments/paystack/webhook")
    .set("content-type", "application/json")
    .set("x-paystack-signature", signature ?? signed.signature)
    .send(signed.body);
}

const chargeSuccess = (reference: string, amount = 400_000_00) => ({
  event: "charge.success",
  data: {
    id: fake.transactions.get(reference)?.id ?? 1,
    reference,
    amount,
    currency: "NGN",
    status: "success",
  },
});

const reload = (id: string) => OrderModel.findById(id).lean();

describe("starting a card payment", () => {
  it("offers Paystack at checkout once it's enabled", async () => {
    const res = await request(app).get("/api/v1/checkout/settings");
    expect(res.body.paymentMethods).toEqual(["bank_transfer", "paystack"]);
  });

  it("reserves stock, sets a short payment window and returns Paystack's checkout URL", async () => {
    const { product, order, reference, url } = await cardOrder();
    expect(order).toMatchObject({ paymentMethod: "paystack", paymentStatus: "awaiting_payment" });
    const minutes = (new Date(order.expiresAt).getTime() - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(55);
    expect(minutes).toBeLessThanOrEqual(60);
    expect((await stockOf(product._id)).variant).toBe(1);

    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:4799\/checkout\//);
    expect(reference).toMatch(/^DTP-[A-Z0-9]{6}-[A-Z0-9]{6}$/);
    const tx = fake.transactions.get(reference)!;
    expect(tx).toMatchObject({ amount: 400_000_00, currency: "NGN", email: "chidi@example.com" });
    expect(tx.callbackUrl).toBe(`http://localhost:5173/order/${order.reference}?paystack=return`);
  });

  it("needs the order's access token, and refuses bank-transfer orders", async () => {
    const { order } = await cardOrder();
    const stranger = await request(app)
      .post(`/api/v1/orders/${order.reference}/paystack`)
      .set("Origin", ORIGIN);
    expect(stranger.status).toBe(404);

    const product = await makeProduct([{ price: 10_000_00, stock: 2 }]);
    const transfer = await placeOrder(app, { items: [item(product)], deliveryMethod: "pickup" });
    const res = await request(app)
      .post(`/api/v1/orders/${transfer.body.order.reference}/paystack`)
      .set("Origin", ORIGIN)
      .set("x-order-token", transfer.body.accessToken);
    expect(res.status).toBe(400);
  });
});

describe("Paystack webhook", () => {
  it("marks the order paid only after re-checking with Paystack, and emails the receipt", async () => {
    const { order, reference } = await cardOrder();
    fake.pay(reference);
    const res = await webhook(chargeSuccess(reference));
    expect(res.status).toBe(200);

    const paid = await reload(order.id);
    expect(paid).toMatchObject({
      paymentStatus: "paid",
      fulfilmentStatus: "processing",
      paystackRef: reference,
      paystack: { channel: "card" },
    });
    expect(paid?.receipt?.number).toMatch(/^RCP-\d{4}-\d{6}$/);
    await flushBackground();
    const [mail] = emails("payment-confirmed");
    expect(mail?.attachments?.[0]?.name).toMatch(/^RCP-/);
  });

  it("rejects a bad or missing signature", async () => {
    const { order, reference } = await cardOrder();
    fake.pay(reference);
    expect((await webhook(chargeSuccess(reference), "deadbeef")).status).toBe(401);
    const unsigned = await request(app)
      .post("/api/v1/payments/paystack/webhook")
      .set("content-type", "application/json")
      .send(JSON.stringify(chargeSuccess(reference)));
    expect(unsigned.status).toBe(401);
    expect((await reload(order.id))?.paymentStatus).toBe("awaiting_payment");
  });

  it("handles a redelivered event once, even when deliveries overlap", async () => {
    const { order, reference } = await cardOrder();
    fake.pay(reference);
    const payload = chargeSuccess(reference);
    const results = await Promise.all([webhook(payload), webhook(payload)]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect((await webhook(payload)).status).toBe(200);

    await flushBackground();
    expect(emails("payment-confirmed")).toHaveLength(1);
    expect(await PaymentEventModel.countDocuments({ reference })).toBe(1);
    const paid = await reload(order.id);
    expect(paid?.history.filter((h) => h.status === "paid")).toHaveLength(1);
  });

  it("ignores a signed event for a transaction Paystack says isn't successful", async () => {
    const { order, reference } = await cardOrder();
    // Not paid at Paystack: the verify call says "abandoned".
    expect((await webhook(chargeSuccess(reference))).status).toBe(200);
    expect((await reload(order.id))?.paymentStatus).toBe("awaiting_payment");
  });

  it("doesn't mark paid when the amount doesn't match, and alerts staff", async () => {
    const { order, reference } = await cardOrder();
    fake.pay(reference, { amount: 100 });
    await webhook(chargeSuccess(reference, 100));
    const after = await reload(order.id);
    expect(after?.paymentStatus).toBe("awaiting_payment");
    expect(after?.history.at(-1)?.message).toMatch(/didn't match/);
    await flushBackground();
    expect(emails("admin-payment-problem")[0]?.subject).toMatch(order.reference);
  });

  it("acknowledges events we don't use and unknown references", async () => {
    expect((await webhook({ event: "transfer.success", data: { id: 9 } })).status).toBe(200);
    expect((await webhook(chargeSuccess("DTP-NOPE00-AAAAAA"))).status).toBe(200);
  });

  it("never pays an order from the browser redirect alone", async () => {
    const { order, reference, accessToken } = await cardOrder();
    fake.pay(reference);
    // The customer comes back to the callback URL; no webhook has arrived.
    const view = await request(app)
      .get(`/api/v1/orders/${order.reference}?paystack=return&reference=${reference}`)
      .set("x-order-token", accessToken);
    expect(view.body.order.paymentStatus).toBe("awaiting_payment");
  });
});

describe("expiry and late payments", () => {
  const expireNow = (id: string) =>
    OrderModel.updateOne({ _id: id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const runExpiry = () =>
    request(app).post("/api/v1/jobs/expire-orders").set("x-jobs-secret", JOBS);

  it("cancels unpaid card orders and releases their stock", async () => {
    const { order, product } = await cardOrder();
    await expireNow(order.id);
    await runExpiry();
    expect((await reload(order.id))?.paymentStatus).toBe("expired");
    expect((await stockOf(product._id)).variant).toBe(3);
  });

  it("asks Paystack before cancelling, so a missed webhook doesn't cancel a paid order", async () => {
    const { order, reference, product } = await cardOrder();
    fake.pay(reference);
    await expireNow(order.id);
    await runExpiry();
    expect(await reload(order.id)).toMatchObject({ paymentStatus: "paid", paystackRef: reference });
    expect((await stockOf(product._id)).variant).toBe(1);
  });

  it("records a payment that arrives after expiry, re-reserving stock if it's there", async () => {
    const { order, reference, product } = await cardOrder();
    await expireNow(order.id);
    await runExpiry();
    expect((await stockOf(product._id)).variant).toBe(3);

    fake.pay(reference);
    await webhook(chargeSuccess(reference));
    expect((await reload(order.id))?.paymentStatus).toBe("paid");
    expect((await stockOf(product._id)).variant).toBe(1);
  });

  it("still records a late payment when the items sold out, and flags it for staff", async () => {
    const { order, reference, product } = await cardOrder();
    await expireNow(order.id);
    await runExpiry();
    await ProductModel.updateOne(
      { _id: product._id },
      { $set: { "variants.0.stock": 0, totalStock: 0 } },
    );

    fake.pay(reference);
    await webhook(chargeSuccess(reference));
    const paid = await reload(order.id);
    expect(paid).toMatchObject({ paymentStatus: "paid", stockShortfall: true });
    expect(paid?.history.at(-1)?.message).toMatch(/sold out/);
    expect((await stockOf(product._id)).variant).toBe(0);
    await flushBackground();
    expect(emails("admin-stock-shortfall")).toHaveLength(1);
  });

  it("alerts staff when a payment arrives for a cancelled order", async () => {
    const { order, reference } = await cardOrder();
    const staff = await signedInAs(app, "staff");
    await staff.post(`/api/v1/admin/orders/${order.id}/cancel`).send({ reason: "Customer asked" });
    fake.pay(reference);
    await webhook(chargeSuccess(reference));
    expect((await reload(order.id))?.paymentStatus).toBe("failed");
    await flushBackground();
    expect(emails("admin-payment-problem")).toHaveLength(1);
  });
});

describe("card refunds", () => {
  async function paidCardOrder() {
    const o = await cardOrder();
    fake.pay(o.reference);
    await webhook(chargeSuccess(o.reference));
    return o;
  }

  it("refunds through Paystack, then completes when Paystack confirms", async () => {
    const { order, reference } = await paidCardOrder();
    const admin = await signedInAs(app, "admin");
    const res = await admin
      .post(`/api/v1/admin/orders/${order.id}/refund`)
      .send({ reason: "Changed my mind", restock: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ paymentStatus: "refunded", refund: { status: "pending" } });
    expect(fake.transactions.get(reference)?.refunded).toBe(true);

    await webhook({
      event: "refund.processed",
      data: {
        transaction_reference: reference,
        refund_reference: "RF1",
        amount: 400_000_00,
        status: "processed",
      },
    });
    expect((await reload(order.id))?.refund?.status).toBe("processed");
  });

  it("doesn't record a refund Paystack refused", async () => {
    const { order, reference } = await paidCardOrder();
    fake.transactions.get(reference)!.refunded = true; // e.g. already refunded in the dashboard
    const admin = await signedInAs(app, "admin");
    const res = await admin
      .post(`/api/v1/admin/orders/${order.id}/refund`)
      .send({ reason: "Changed my mind" });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/fully reversed/);
    expect((await reload(order.id))?.paymentStatus).toBe("paid");
  });

  it("marks orders refunded from the Paystack dashboard, and alerts on failed refunds", async () => {
    const { order, reference } = await paidCardOrder();
    await webhook({
      event: "refund.pending",
      data: { transaction_reference: reference, amount: 400_000_00, status: "pending" },
    });
    expect(await reload(order.id)).toMatchObject({
      paymentStatus: "refunded",
      refund: { status: "pending", by: "Paystack" },
    });

    await webhook({
      event: "refund.failed",
      data: { transaction_reference: reference, amount: 400_000_00, status: "failed" },
    });
    expect((await reload(order.id))?.refund?.status).toBe("failed");
    await flushBackground();
    expect(emails("admin-payment-problem")).toHaveLength(1);
  });
});
