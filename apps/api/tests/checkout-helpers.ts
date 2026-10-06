import request from "supertest";
import type { Application } from "express";
import type { PlaceOrderInput, PlacedOrder, Quote } from "@dtp/shared";
import { CouponModel } from "../src/modules/checkout/coupon.model.js";
import { DeliveryZoneModel } from "../src/modules/checkout/delivery-zone.model.js";
import { ProductModel } from "../src/modules/catalog/product.model.js";
import { BrandModel, CategoryModel } from "../src/modules/catalog/taxonomy.models.js";
import { SettingsModel } from "../src/modules/settings/settings.model.js";
import { ORIGIN } from "./helpers.js";

let counter = 0;

/** Creates an active product with the given variants (prices in kobo). */
export async function makeProduct(
  variants: { price: number; salePrice?: number; stock: number; colour?: string }[],
  name?: string,
) {
  const n = ++counter;
  name ??= `Phone ${n}`;
  const [brand, category] = await Promise.all([
    BrandModel.findOneAndUpdate(
      { slug: "testbrand" },
      { name: "TestBrand", slug: "testbrand" },
      { upsert: true, returnDocument: "after" },
    ),
    CategoryModel.findOneAndUpdate(
      { slug: "phones" },
      { name: "Phones", slug: "phones" },
      { upsert: true, returnDocument: "after" },
    ),
  ]);
  const doc = new ProductModel({
    name,
    slug: `${name.toLowerCase().replace(/\s+/g, "-")}-${counter}`,
    brand: brand!._id,
    brandName: brand!.name,
    brandSlug: brand!.slug,
    category: category!._id,
    categoryName: category!.name,
    categorySlug: category!.slug,
    condition: "new",
    status: "active",
    variants: variants.map((v, i) => ({ sku: `SKU-${n}-${i}`, isActive: true, ...v })),
  });
  await doc.save();
  return doc;
}

export async function makeZone(fee = 300_000, name = "Lagos Mainland") {
  return DeliveryZoneModel.create({ name, fee, eta: "1–2 days" });
}

export async function makeCoupon(overrides: Record<string, unknown> = {}) {
  return CouponModel.create({ code: "SAVE10", type: "percent", value: 10, ...overrides });
}

export async function configureSettings(overrides: Record<string, unknown> = {}) {
  await SettingsModel.findOneAndUpdate(
    { key: "store" },
    {
      $set: {
        bankAccounts: [
          { bankName: "Test Bank", accountName: "Dreytheplug Ltd", accountNumber: "0123456789" },
        ],
        orderAlertEmails: ["alerts@dreytheplug.test"],
        ...overrides,
      },
    },
    { upsert: true, setDefaultsOnInsert: true },
  );
}

export const customer = {
  name: "Chidi Okafor",
  email: "chidi@example.com",
  phone: "+234 803 000 0000",
};
export const address = { line1: "12 Allen Avenue", city: "Ikeja", state: "Lagos" };

export async function quote(app: Application, body: object): Promise<Quote> {
  const res = await request(app).post("/api/v1/checkout/quote").send(body);
  if (res.status !== 200)
    throw new Error(`quote failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as Quote;
}

/** Places an order, first fetching the quote so expectedTotal is right. */
export async function placeOrder(
  app: Application,
  input: Omit<PlaceOrderInput, "expectedTotal" | "customer" | "paymentMethod"> &
    Partial<PlaceOrderInput>,
  agent?: ReturnType<typeof request.agent>,
) {
  const q = await quote(app, {
    items: input.items,
    deliveryMethod: input.deliveryMethod,
    deliveryZoneId: input.deliveryZoneId,
    couponCode: input.couponCode,
  });
  const body = {
    customer,
    paymentMethod: "bank_transfer",
    expectedTotal: q.total,
    ...input,
  };
  const req = agent
    ? agent.post("/api/v1/orders")
    : request(app).post("/api/v1/orders").set("Origin", ORIGIN);
  const res = await req.send(body);
  return res as request.Response & { body: PlacedOrder };
}

export const item = (
  product: Awaited<ReturnType<typeof makeProduct>>,
  quantity = 1,
  variantIndex = 0,
) => ({
  productId: product._id.toString(),
  variantId: product.variants[variantIndex]!._id.toString(),
  quantity,
});

export async function stockOf(productId: unknown, variantIndex = 0) {
  const p = await ProductModel.findById(productId).lean();
  return { variant: p!.variants[variantIndex]!.stock, total: p!.totalStock, sales: p!.salesCount };
}

/** A real 1×1 PNG. */
export const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" +
    "1f15c4890000000d49444154789c6360000002000154a24f5f0000000049454e44ae426082",
  "hex",
);
