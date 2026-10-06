/**
 * Seeds the catalogue with sample categories, brands and ~35 products.
 * REPLACES all existing products, categories, brands and reviews.
 *
 *   npm run seed -w @dtp/api
 *
 * Refuses to run when NODE_ENV=production unless --force is passed.
 */
import { slugify, toMinorUnits } from "@dtp/shared";
import { env } from "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { ProductModel } from "../modules/catalog/product.model.js";
import { ReviewModel } from "../modules/catalog/review.model.js";
import { BrandModel, CategoryModel } from "../modules/catalog/taxonomy.models.js";
import { CouponModel } from "../modules/checkout/coupon.model.js";
import { DeliveryZoneModel } from "../modules/checkout/delivery-zone.model.js";
import { seedBrands, seedCategories, seedDeliveryZones, seedProducts } from "./seed-data.js";

export async function seedCatalog(): Promise<{ products: number }> {
  await Promise.all([
    ProductModel.deleteMany({}),
    CategoryModel.deleteMany({}),
    BrandModel.deleteMany({}),
    ReviewModel.deleteMany({}),
  ]);

  const categories = await CategoryModel.insertMany(
    seedCategories.map((c, i) => ({ ...c, sortOrder: i, isActive: true })),
  );
  const brands = await BrandModel.insertMany(seedBrands.map((b) => ({ ...b, isActive: true })));
  const bySlug = <T extends { slug: string }>(docs: T[], slug: string) => {
    const doc = docs.find((d) => d.slug === slug);
    if (!doc) throw new Error(`Seed data references unknown slug "${slug}"`);
    return doc;
  };

  const DAY = 24 * 60 * 60 * 1000;
  const docs = [];
  for (const p of seedProducts) {
    const brand = bySlug(brands, p.brand);
    const category = bySlug(categories, p.category);
    const listedAt = new Date(Date.now() - p.listedDaysAgo * DAY);
    const doc = new ProductModel({
      name: p.name,
      slug: slugify(`${p.name} ${p.condition === "new" ? "" : p.condition.replace("_", " ")}`),
      brand: brand._id,
      brandName: brand.name,
      brandSlug: brand.slug,
      category: category._id,
      categoryName: category.name,
      categorySlug: category.slug,
      condition: p.condition,
      warranty: p.warranty,
      shortDescription: p.shortDescription,
      description: p.description,
      images: [],
      specs: p.specs.map(([key, value]) => ({ key, value })),
      variants: p.variants.map((v) => ({
        ...v,
        price: toMinorUnits(v.price),
        salePrice: v.salePrice === undefined ? undefined : toMinorUnits(v.salePrice),
        isActive: true,
      })),
      tags: p.tags,
      featured: p.featured ?? false,
      status: "active",
      salesCount: p.salesCount,
      createdAt: listedAt,
      updatedAt: listedAt,
    });
    // Runs the pre-validate hook that derives prices and stock from variants.
    await doc.validate();
    docs.push(doc.toObject());
  }
  // One batch insert (keeps the back-dated createdAt for "New arrivals").
  await ProductModel.collection.insertMany(docs);
  return { products: seedProducts.length };
}

/** Sample delivery zones and a welcome coupon. Replaces existing zones; keeps used coupons. */
export async function seedCheckout(): Promise<void> {
  await DeliveryZoneModel.deleteMany({});
  await DeliveryZoneModel.insertMany(
    seedDeliveryZones.map((z, i) => ({
      ...z,
      fee: toMinorUnits(z.fee),
      sortOrder: i,
      isActive: true,
    })),
  );
  await CouponModel.updateOne(
    { code: "WELCOME10" },
    {
      $setOnInsert: {
        code: "WELCOME10",
        description: "10% off your first order (max ₦20,000)",
        type: "percent",
        value: 10,
        minSubtotal: toMinorUnits(50_000),
        maxDiscount: toMinorUnits(20_000),
        isActive: true,
      },
    },
    { upsert: true },
  );
}

// Run only when executed directly (the tests import seedCatalog).
if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/seed.ts")) {
  if (env.isProduction && !process.argv.includes("--force")) {
    console.error("Refusing to seed in production. Pass --force if you really mean it.");
    process.exit(1);
  }
  if (!env.MONGO_URI) throw new Error("MONGO_URI is not set");
  await connectDB(env.MONGO_URI);
  await ProductModel.syncIndexes();
  const { products } = await seedCatalog();
  await seedCheckout();
  console.warn(
    `Seeded ${seedCategories.length} categories, ${seedBrands.length} brands, ${products} products, ${seedDeliveryZones.length} delivery zones and the WELCOME10 coupon.`,
  );
  await disconnectDB();
}
