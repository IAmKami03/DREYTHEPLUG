import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";
import type { Category } from "@dtp/shared";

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

/** Categories and brands share a shape (name, slug, image, sort order). */
function taxonomySchema() {
  return new Schema(
    {
      name: { type: String, required: true, trim: true },
      slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
      description: { type: String, default: "" },
      image: { type: imageSchema, default: undefined },
      sortOrder: { type: Number, default: 0 },
      isActive: { type: Boolean, default: true, index: true },
    },
    { timestamps: true },
  );
}

const categorySchema = taxonomySchema();
const brandSchema = taxonomySchema();

export type TaxonomyDoc = HydratedDocument<InferSchemaType<typeof categorySchema>>;

export const CategoryModel = model("Category", categorySchema);
export const BrandModel = model("Brand", brandSchema);

export function toTaxonomy(doc: TaxonomyDoc, productCount?: number): Category {
  return {
    id: doc._id.toString(),
    name: doc.name,
    slug: doc.slug,
    description: doc.description ?? "",
    ...(doc.image?.url
      ? {
          image: {
            url: doc.image.url,
            ...(doc.image.publicId ? { publicId: doc.image.publicId } : {}),
            ...(doc.image.alt ? { alt: doc.image.alt } : {}),
          },
        }
      : {}),
    sortOrder: doc.sortOrder ?? 0,
    isActive: doc.isActive ?? true,
    ...(productCount !== undefined ? { productCount } : {}),
  };
}
