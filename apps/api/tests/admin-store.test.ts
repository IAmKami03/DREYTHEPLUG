import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import type { AdminCustomer, SalesOverview, StoreSettingsInput } from "@dtp/shared";
import { flushBackground } from "../src/lib/background.js";
import { testOutbox } from "../src/modules/email/mailer.js";
import { OrderModel } from "../src/modules/orders/order.model.js";
import { bucketKeys } from "../src/modules/reports/sales.service.js";
import { UserModel } from "../src/modules/users/user.model.js";
import { configureSettings, customer, item, makeProduct, placeOrder } from "./checkout-helpers.js";
import { makeApp, signedInAs } from "./helpers.js";

const app = makeApp();

beforeEach(async () => {
  await configureSettings();
});

const settings: StoreSettingsInput = {
  business: {
    name: "Dreytheplug",
    address: "12 Computer Village, Ikeja, Lagos",
    phone: "+234 801 234 5678",
    email: "hello@dreytheplug.com",
    whatsapp: "+234 801 234 5678",
  },
  bankAccounts: [
    { bankName: "Test Bank", accountName: "Dreytheplug Ltd", accountNumber: "0123456789" },
  ],
  paymentMethods: ["bank_transfer"],
  transferWindowHours: 12,
  freeDeliveryThreshold: 500_000_00,
  pickup: { enabled: true, address: "12 Computer Village", hours: "Mon–Sat 9–6" },
  orderAlertEmails: ["orders@dreytheplug.com"],
};

describe("store settings", () => {
  it("are admin-only", async () => {
    const staff = await signedInAs(app, "staff");
    expect((await staff.get("/api/v1/admin/settings")).status).toBe(403);
    expect((await staff.put("/api/v1/admin/settings").send(settings)).status).toBe(403);
    expect((await request(app).get("/api/v1/admin/settings")).status).toBe(401);
  });

  it("save, and drive checkout (payment window, free delivery)", async () => {
    const admin = await signedInAs(app, "admin");
    const res = await admin.put("/api/v1/admin/settings").send(settings);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      transferWindowHours: 12,
      freeDeliveryThreshold: 500_000_00,
      business: { whatsapp: "2348012345678" },
      paystackAvailable: false,
    });
    expect(res.body.updatedBy).toMatch(/Test admin/);

    const checkout = await request(app).get("/api/v1/checkout/settings");
    expect(checkout.body).toMatchObject({
      transferWindowHours: 12,
      freeDeliveryThreshold: 500_000_00,
    });

    // Clearing the threshold turns free delivery off.
    const cleared = await admin
      .put("/api/v1/admin/settings")
      .send({ ...settings, freeDeliveryThreshold: null });
    expect(cleared.body.freeDeliveryThreshold).toBeNull();
    expect(
      (await request(app).get("/api/v1/checkout/settings")).body.freeDeliveryThreshold,
    ).toBeUndefined();
  });

  it("emails every admin when the bank details change, and not otherwise", async () => {
    const admin = await signedInAs(app, "admin");
    await admin.put("/api/v1/admin/settings").send(settings);
    await flushBackground();
    expect(testOutbox.filter((m) => m.tags?.includes("admin-bank-details-changed"))).toHaveLength(
      0,
    );

    await admin.put("/api/v1/admin/settings").send({
      ...settings,
      bankAccounts: [
        { bankName: "Other Bank", accountName: "Someone Else", accountNumber: "9999999999" },
      ],
    });
    await flushBackground();
    const [alert] = testOutbox.filter((m) => m.tags?.includes("admin-bank-details-changed"));
    const to = (Array.isArray(alert?.to) ? alert.to : [alert?.to]).map((r) => r?.email);
    const adminEmail = (await UserModel.findOne({ role: "admin" }).lean())!.email;
    expect(to).toEqual(expect.arrayContaining([adminEmail, "orders@dreytheplug.com"]));
    expect(alert?.html).toContain("9999999999");
    expect(alert?.html).toContain("0123456789");
  });

  it("rejects invalid settings with field errors", async () => {
    const admin = await signedInAs(app, "admin");
    const res = await admin.put("/api/v1/admin/settings").send({
      ...settings,
      bankAccounts: [],
      transferWindowHours: 0,
    });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields)).toEqual(
      expect.arrayContaining(["bankAccounts", "transferWindowHours"]),
    );
  });
});

describe("customers", () => {
  it("lists registered and guest customers with their spend", async () => {
    const staff = await signedInAs(app, "staff");
    const shopper = await signedInAs(app);
    const product = await makeProduct([{ price: 10_000_00, stock: 10 }]);

    // A guest with two orders (one paid), and the registered shopper with one.
    const g1 = await placeOrder(app, { items: [item(product)], deliveryMethod: "pickup" });
    await placeOrder(app, { items: [item(product, 2)], deliveryMethod: "pickup" });
    await staff.post(`/api/v1/admin/orders/${g1.body.order.id}/confirm-payment`).send({});
    const shopperEmail = (await shopper.get("/api/v1/auth/me")).body.user.email as string;
    await placeOrder(
      app,
      {
        items: [item(product)],
        deliveryMethod: "pickup",
        customer: { name: "Shopper", email: shopperEmail, phone: "08030000000" },
      },
      shopper,
    );

    const all = await staff.get("/api/v1/admin/customers?sort=spent");
    expect(all.status).toBe(200);
    const items = all.body.items as AdminCustomer[];
    const guest = items.find((c) => c.email === customer.email);
    expect(guest).toMatchObject({
      orders: 2,
      paidOrders: 1,
      totalSpent: 10_000_00,
      name: customer.name,
    });
    expect(guest?.userId).toBeUndefined();
    expect(items[0]?.email).toBe(customer.email); // highest spend first

    const registered = items.find((c) => c.email === shopperEmail);
    expect(registered).toMatchObject({
      orders: 1,
      paidOrders: 0,
      role: "customer",
      name: "Test customer",
    });
    expect(registered?.userId).toBeTruthy();

    const guests = await staff.get("/api/v1/admin/customers?type=guest");
    expect(guests.body.items.map((c: AdminCustomer) => c.email)).toEqual([customer.email]);

    const search = await staff.get(`/api/v1/admin/customers?q=${encodeURIComponent("chidi@")}`);
    expect(search.body.total).toBe(1);
  });

  it("lets admins (not staff) change roles, but not their own", async () => {
    const admin = await signedInAs(app, "admin");
    const staff = await signedInAs(app, "staff");
    const target = await signedInAs(app);
    const targetId = (await target.get("/api/v1/auth/me")).body.user.id as string;
    const adminId = (await admin.get("/api/v1/auth/me")).body.user.id as string;

    expect(
      (await staff.patch(`/api/v1/admin/users/${targetId}/role`).send({ role: "admin" })).status,
    ).toBe(403);
    const promoted = await admin
      .patch(`/api/v1/admin/users/${targetId}/role`)
      .send({ role: "staff" });
    expect(promoted.body.user.role).toBe("staff");
    // Takes effect at once: the role is re-read on every admin request.
    expect((await target.get("/api/v1/admin/ping")).status).toBe(200);

    const self = await admin
      .patch(`/api/v1/admin/users/${adminId}/role`)
      .send({ role: "customer" });
    expect(self.status).toBe(400);
  });
});

describe("sales overview", () => {
  it("buckets days in the store's time zone and fills gaps", () => {
    const keys = bucketKeys(
      new Date("2026-03-01T22:30:00Z"),
      new Date("2026-03-03T10:00:00Z"),
      "day",
      "Africa/Lagos",
    );
    // 22:30 UTC on 1 March is 23:30 in Lagos, still 1 March.
    expect(keys).toEqual(["2026-03-01", "2026-03-02", "2026-03-03"]);
    expect(
      bucketKeys(
        new Date("2026-03-04T12:00:00Z"),
        new Date("2026-03-17T12:00:00Z"),
        "week",
        "Africa/Lagos",
      ),
    ).toEqual(["2026-03-02", "2026-03-09", "2026-03-16"]);
  });

  it("totals paid orders, compares with the previous period and ranks products", async () => {
    const staff = await signedInAs(app, "staff");
    const admin = await signedInAs(app, "admin");
    const phone = await makeProduct([{ price: 100_000_00, stock: 20 }], "Big Phone");
    const cable = await makeProduct([{ price: 5_000_00, stock: 20 }], "Cable");

    const pay = async (items: ReturnType<typeof item>[]) => {
      const placed = await placeOrder(app, { items, deliveryMethod: "pickup" });
      await staff.post(`/api/v1/admin/orders/${placed.body.order.id}/confirm-payment`).send({});
      return placed.body.order.id as string;
    };
    await pay([item(phone)]);
    await pay([item(cable, 3)]);
    const refunded = await pay([item(cable)]);
    await admin.post(`/api/v1/admin/orders/${refunded}/refund`).send({ reason: "Changed mind" });
    const old = await pay([item(phone)]);
    // Paid 40 days ago: in the previous 30-day period.
    await OrderModel.updateOne(
      { _id: old },
      { $set: { paidAt: new Date(Date.now() - 40 * 86_400_000) } },
    );
    await placeOrder(app, { items: [item(cable)], deliveryMethod: "pickup" }); // unpaid

    const res = await staff.get("/api/v1/admin/reports/sales?range=30d");
    expect(res.status).toBe(200);
    const s = res.body as SalesOverview;
    expect(s).toMatchObject({
      revenue: 115_000_00,
      orders: 2,
      averageOrderValue: 57_500_00,
      refunds: { count: 1, amount: 5_000_00 },
      previous: { revenue: 100_000_00, orders: 1 },
      bucket: "day",
      attention: { awaitingPayment: 1, toFulfil: 3 },
    });
    expect(s.topProducts.map((p) => [p.name, p.quantity])).toEqual([
      ["Big Phone", 1],
      ["Cable", 3],
    ]);
    expect(s.series.length).toBeGreaterThanOrEqual(30);
    expect(s.series.reduce((sum, p) => sum + p.revenue, 0)).toBe(115_000_00);
    expect(s.paymentMethods).toEqual([{ method: "bank_transfer", orders: 2, revenue: 115_000_00 }]);
  });

  it("is staff-only", async () => {
    const customerAgent = await signedInAs(app);
    expect((await customerAgent.get("/api/v1/admin/reports/sales")).status).toBe(403);
  });
});
