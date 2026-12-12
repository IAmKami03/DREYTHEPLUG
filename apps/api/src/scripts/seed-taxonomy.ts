/**
 * Adds the standard categories and brands (no products, zones or coupons).
 * Safe on a live store: it only inserts ones whose slug is missing, and never
 * changes or deletes anything that exists.
 *
 *   npm run seed:taxonomy -w @dtp/api
 *   npm run seed:taxonomy -w @dtp/api -- --db dreytheplug   # same cluster, another database
 */
import { parseArgs } from "node:util";
import { env } from "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { BrandModel, CategoryModel } from "../modules/catalog/taxonomy.models.js";
import { seedBrands, seedCategories } from "./seed-data.js";

export async function seedTaxonomy(): Promise<{ categories: number; brands: number }> {
  const categories = await CategoryModel.bulkWrite(
    seedCategories.map((c, i) => ({
      updateOne: {
        filter: { slug: c.slug },
        update: { $setOnInsert: { ...c, sortOrder: i, isActive: true } },
        upsert: true,
      },
    })),
  );
  const brands = await BrandModel.bulkWrite(
    seedBrands.map((b) => ({
      updateOne: {
        filter: { slug: b.slug },
        update: { $setOnInsert: { ...b, isActive: true } },
        upsert: true,
      },
    })),
  );
  return { categories: categories.upsertedCount, brands: brands.upsertedCount };
}

/** Points the URI at another database on the same cluster (keeps credentials and options). */
export function withDatabase(uri: string, db: string): string {
  const url = new URL(uri);
  url.pathname = `/${db}`;
  return url.toString();
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/seed-taxonomy.ts")) {
  const { values } = parseArgs({ options: { db: { type: "string" } } });
  if (!env.MONGO_URI) throw new Error("MONGO_URI is not set");
  const uri = values.db ? withDatabase(env.MONGO_URI, values.db) : env.MONGO_URI;
  await connectDB(uri);
  const added = await seedTaxonomy();
  const [categories, brands] = await Promise.all([
    CategoryModel.countDocuments(),
    BrandModel.countDocuments(),
  ]);
  console.warn(
    `Database "${new URL(uri).pathname.slice(1)}": added ${added.categories} categories and ${added.brands} brands (now ${categories} and ${brands}).`,
  );
  await disconnectDB();
}
