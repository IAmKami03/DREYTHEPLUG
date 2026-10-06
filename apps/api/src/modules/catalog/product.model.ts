import { type HydratedDocument, type InferSchemaType, Schema, Types, model } from "mongoose";
import { PRODUCT_CONDITIONS, PRODUCT_STATUSES } from "@dtp/shared";

const imageSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: String,
    alt: String,
    width: Number,
    height: Number,
  },
  { _id: false },
);

/** Each variant has its own SKU, price and stock (e.g. 256GB / Blue). */
const variantSchema = new Schema({
  sku: { type: String, required: true, uppercase: true, trim: true },
  storage: String,
  ram: String,
  colour: String,
  price: { type: Number, required: true, min: 0 },
  salePrice: { type: Number, min: 0 },
  stock: { type: Number, required: true, min: 0, default: 0 },
  isActive: { type: Boolean, default: true },
});

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    brand: { type: Schema.Types.ObjectId, ref: "Brand", required: true },
    category: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    // Denormalised for filtering, sorting and text search without joins.
    brandName: { type: String, required: true },
    brandSlug: { type: String, required: true },
    categoryName: { type: String, required: true },
    categorySlug: { type: String, required: true },

    condition: { type: String, enum: PRODUCT_CONDITIONS, required: true },
    warranty: { type: String, default: "" },
    shortDescription: { type: String, default: "" },
    description: { type: String, default: "" },
    images: { type: [imageSchema], default: [] },
    // Flexible specs: phones and laptops have different keys. Stored as an
    // ordered list so the admin controls the display order.
    specs: {
      type: [new Schema({ key: String, value: String }, { _id: false })],
      default: [],
    },
    variants: { type: [variantSchema], default: [] },
    tags: { type: [String], default: [] },
    featured: { type: Boolean, default: false },
    status: { type: String, enum: PRODUCT_STATUSES, default: "draft" },

    // Derived from variants on every save (see pre-validate hook).
    minPrice: { type: Number, default: 0 },
    maxPrice: { type: Number, default: 0 },
    compareAtPrice: { type: Number },
    onSale: { type: Boolean, default: false },
    totalStock: { type: Number, default: 0 },

    salesCount: { type: Number, default: 0 },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

productSchema.index({ status: 1, categorySlug: 1, minPrice: 1 });
productSchema.index({ status: 1, brandSlug: 1, minPrice: 1 });
productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ status: 1, salesCount: -1 });
productSchema.index({ status: 1, featured: 1 });
productSchema.index({ "variants.sku": 1 }, { unique: true, sparse: true });
// Fallback search for local dev; production uses Atlas Search (see search.ts).
productSchema.index(
  { name: "text", brandName: "text", categoryName: "text", tags: "text", shortDescription: "text" },
  {
    name: "product_text",
    weights: { name: 10, brandName: 6, tags: 4, categoryName: 3, shortDescription: 1 },
  },
);

productSchema.pre("validate", function () {
  const active = this.variants.filter((v) => v.isActive);
  const effective = active.map((v) => v.salePrice ?? v.price);
  this.minPrice = effective.length ? Math.min(...effective) : 0;
  this.maxPrice = effective.length ? Math.max(...effective) : 0;
  this.onSale = active.some((v) => v.salePrice !== undefined && v.salePrice !== null);
  const cheapest = active.find((v) => (v.salePrice ?? v.price) === this.minPrice);
  this.compareAtPrice = cheapest?.salePrice != null ? cheapest.price : undefined;
  this.totalStock = active.reduce((sum, v) => sum + v.stock, 0);
});

export type Product = InferSchemaType<typeof productSchema>;
export type ProductDoc = HydratedDocument<Product>;
export const ProductModel = model("Product", productSchema);

export const toObjectId = (id: string) => new Types.ObjectId(id);
