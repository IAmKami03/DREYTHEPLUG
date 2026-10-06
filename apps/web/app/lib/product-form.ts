import {
  productInputSchema,
  toMinorUnits,
  type AdminProduct,
  type ProductCondition,
  type ProductImage,
  type ProductInput,
  type ProductStatus,
} from "@dtp/shared";

/** Form state: prices are typed in naira as text; tags as a comma list. */
export interface ProductFormValues {
  name: string;
  slug: string;
  brand: string;
  category: string;
  condition: ProductCondition;
  warranty: string;
  shortDescription: string;
  description: string;
  status: ProductStatus;
  featured: boolean;
  tags: string;
  images: ProductImage[];
  specs: { key: string; value: string }[];
  variants: {
    id?: string;
    sku: string;
    storage: string;
    ram: string;
    colour: string;
    price: string;
    salePrice: string;
    stock: string;
    isActive: boolean;
  }[];
}

export const emptyVariant = (): ProductFormValues["variants"][number] => ({
  sku: "",
  storage: "",
  ram: "",
  colour: "",
  price: "",
  salePrice: "",
  stock: "0",
  isActive: true,
});

export function emptyProductForm(): ProductFormValues {
  return {
    name: "",
    slug: "",
    brand: "",
    category: "",
    condition: "new",
    warranty: "",
    shortDescription: "",
    description: "",
    status: "draft",
    featured: false,
    tags: "",
    images: [],
    specs: [],
    variants: [emptyVariant()],
  };
}

const naira = (minor: number | undefined) => (minor === undefined ? "" : String(minor / 100));

export function productToForm(p: AdminProduct): ProductFormValues {
  return {
    name: p.name,
    slug: p.slug,
    brand: p.brand.id,
    category: p.category.id,
    condition: p.condition,
    warranty: p.warranty,
    shortDescription: p.shortDescription,
    description: p.description,
    status: p.status,
    featured: p.featured,
    tags: p.tags.join(", "),
    images: p.images,
    specs: p.specs,
    variants: p.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      storage: v.storage ?? "",
      ram: v.ram ?? "",
      colour: v.colour ?? "",
      price: naira(v.price),
      salePrice: naira(v.salePrice),
      stock: String(v.stock),
      isActive: v.isActive,
    })),
  };
}

/** "₦1,250,000" / "1250000.5" -> kobo; blank -> undefined; junk -> NaN (fails validation). */
function parseNaira(text: string): number | undefined {
  const cleaned = text.replace(/[₦,\s]/g, "");
  if (cleaned === "") return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? toMinorUnits(n) : Number.NaN;
}

export function formToInput(v: ProductFormValues): ProductInput {
  return {
    name: v.name,
    ...(v.slug.trim() ? { slug: v.slug.trim() } : {}),
    brand: v.brand,
    category: v.category,
    condition: v.condition,
    warranty: v.warranty,
    shortDescription: v.shortDescription,
    description: v.description,
    status: v.status,
    featured: v.featured,
    tags: v.tags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean),
    images: v.images,
    specs: v.specs.filter((s) => s.key.trim() || s.value.trim()),
    variants: v.variants.map((x) => ({
      ...(x.id ? { id: x.id } : {}),
      sku: x.sku,
      storage: x.storage,
      ram: x.ram,
      colour: x.colour,
      price: parseNaira(x.price) as number,
      salePrice: parseNaira(x.salePrice),
      stock: x.stock.trim() === "" ? (undefined as unknown as number) : Number(x.stock),
      isActive: x.isActive,
    })),
  };
}

/** Field errors keyed by form path ("variants.0.price"), for react-hook-form's setError. */
export function validateProductForm(v: ProductFormValues): Record<string, string> | null {
  const result = productInputSchema.safeParse(formToInput(v));
  if (result.success) return null;
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    // Tag errors point at "tags.3"; the form has a single tags field.
    const path = issue.path[0] === "tags" ? "tags" : issue.path.join(".") || "root";
    errors[path] ??= issue.message;
  }
  return errors;
}
