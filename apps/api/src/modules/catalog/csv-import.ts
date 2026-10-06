import { parse } from "csv-parse/sync";
import {
  PRODUCT_CONDITIONS,
  PRODUCT_CONDITION_LABELS,
  productInputSchema,
  slugify,
  toMinorUnits,
  type ProductCondition,
  type ProductInputParsed,
} from "@dtp/shared";
import { badRequest } from "../../lib/errors.js";
import { ProductModel } from "./product.model.js";
import { BrandModel, CategoryModel } from "./taxonomy.models.js";
import { createProduct, updateProduct } from "./admin-catalog.service.js";

/** Column order of the downloadable template. One row per variant. */
export const CSV_COLUMNS = [
  "slug",
  "name",
  "brand",
  "category",
  "condition",
  "warranty",
  "short_description",
  "description",
  "status",
  "featured",
  "tags",
  "image_urls",
  "specs",
  "sku",
  "storage",
  "ram",
  "colour",
  "price",
  "sale_price",
  "stock",
] as const;

export const CSV_TEMPLATE = `${CSV_COLUMNS.join(",")}
iphone-15-128gb-uk-used,iPhone 15,Apple,Phones,UK-used,6 months,"A16 Bionic, Dynamic Island, 48MP camera",,active,yes,iphone|apple,,"Display: 6.1-inch Super Retina XDR | Chip: A16 Bionic | Battery: 3349 mAh",IP15-128-BLK,128GB,6GB,Black,720000,,4
iphone-15-128gb-uk-used,iPhone 15,Apple,Phones,UK-used,6 months,,,,,,,,IP15-256-BLU,256GB,6GB,Blue,820000,790000,2
`;

export const MAX_CSV_ROWS = 2000;

type Row = Record<(typeof CSV_COLUMNS)[number], string>;

export interface ImportResult {
  dryRun: boolean;
  created: number;
  updated: number;
  errors: { row: number; message: string }[];
}

const list = (v: string) =>
  v
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);

const truthy = (v: string) => ["yes", "true", "1", "y"].includes(v.trim().toLowerCase());

/** Accepts "UK-used", "uk_used", "Refurbished"… */
function parseCondition(v: string): ProductCondition | undefined {
  const norm = v
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if ((PRODUCT_CONDITIONS as readonly string[]).includes(norm)) return norm as ProductCondition;
  const byLabel = Object.entries(PRODUCT_CONDITION_LABELS).find(
    ([, label]) => label.toLowerCase() === v.trim().toLowerCase(),
  );
  return byLabel?.[0] as ProductCondition | undefined;
}

function parsePrice(v: string): number | undefined {
  const cleaned = v.replace(/[₦,\s]/g, "");
  if (cleaned === "") return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? toMinorUnits(n) : Number.NaN;
}

export async function importProductsCsv(csv: string, dryRun: boolean): Promise<ImportResult> {
  let rows: Row[];
  try {
    rows = parse(csv, {
      columns: (header: string[]) => header.map((h) => h.trim().toLowerCase()),
      skip_empty_lines: true,
      trim: true,
      bom: true,
    }) as Row[];
  } catch (err) {
    throw badRequest(`Could not read the CSV: ${(err as Error).message}`);
  }
  if (rows.length === 0) throw badRequest("The CSV has no rows.");
  if (rows.length > MAX_CSV_ROWS)
    throw badRequest(`Import at most ${MAX_CSV_ROWS} rows at a time.`);
  const missing = ["name", "brand", "category", "sku", "price", "stock"].filter(
    (c) => !(c in (rows[0] as object)),
  );
  if (missing.length) throw badRequest(`Missing required column(s): ${missing.join(", ")}`);

  const [brands, categories] = await Promise.all([BrandModel.find(), CategoryModel.find()]);
  const findTaxonomy = (docs: typeof brands, v: string) => {
    const key = v.trim().toLowerCase();
    return docs.find(
      (d) => d.slug === key || d.name.toLowerCase() === key || d.slug === slugify(v),
    );
  };

  // Group variant rows by product (slug, or slugified name when slug is blank).
  const groups = new Map<
    string,
    { first: Row; firstRow: number; rows: { row: Row; n: number }[] }
  >();
  rows.forEach((row, i) => {
    const n = i + 2; // header is row 1
    const key = row.slug?.trim().toLowerCase() || slugify(row.name ?? "");
    const group = groups.get(key);
    if (group) group.rows.push({ row, n });
    else groups.set(key, { first: row, firstRow: n, rows: [{ row, n }] });
  });

  const result: ImportResult = { dryRun, created: 0, updated: 0, errors: [] };

  for (const [slug, { first, firstRow, rows: variantRows }] of groups) {
    const brand = findTaxonomy(brands, first.brand ?? "");
    const category = findTaxonomy(categories, first.category ?? "");
    const condition = parseCondition(first.condition || "new");
    const problems: string[] = [];
    if (!brand) problems.push(`Unknown brand "${first.brand}". Create it first.`);
    if (!category) problems.push(`Unknown category "${first.category}". Create it first.`);
    if (!condition) problems.push(`Unknown condition "${first.condition}".`);
    if (problems.length) {
      result.errors.push({ row: firstRow, message: problems.join(" ") });
      continue;
    }

    const existing = await ProductModel.findOne({ slug }, { variants: 1 }).lean();
    const raw = {
      name: first.name,
      slug: slug || undefined,
      brand: brand!._id.toString(),
      category: category!._id.toString(),
      condition,
      warranty: first.warranty ?? "",
      shortDescription: first.short_description ?? "",
      description: first.description ?? "",
      status: (first.status || "draft").toLowerCase(),
      featured: truthy(first.featured ?? ""),
      tags: list(first.tags ?? ""),
      images: list(first.image_urls ?? "").map((url) => ({ url })),
      specs: (first.specs ?? "")
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((pair) => {
          const at = pair.indexOf(":");
          return at === -1
            ? { key: pair, value: "" }
            : { key: pair.slice(0, at).trim(), value: pair.slice(at + 1).trim() };
        }),
      variants: variantRows.map(({ row }) => {
        const sku = (row.sku ?? "").trim().toUpperCase();
        const existingId = existing?.variants.find((v) => v.sku === sku)?._id.toString();
        return {
          ...(existingId ? { id: existingId } : {}),
          sku,
          storage: row.storage,
          ram: row.ram,
          colour: row.colour,
          price: parsePrice(row.price ?? ""),
          salePrice: parsePrice(row.sale_price ?? ""),
          stock: row.stock === "" || row.stock === undefined ? undefined : Number(row.stock),
          isActive: true,
        };
      }),
    };

    const parsed = productInputSchema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        // Point variant errors at the row that holds that variant.
        const variantIdx = issue.path[0] === "variants" ? Number(issue.path[1]) : undefined;
        const row = variantIdx !== undefined ? (variantRows[variantIdx]?.n ?? firstRow) : firstRow;
        const field = issue.path.slice(variantIdx !== undefined ? 2 : 0).join(".") || "row";
        result.errors.push({ row, message: `${field}: ${issue.message}` });
      }
      continue;
    }

    if (dryRun) {
      if (existing) result.updated++;
      else result.created++;
      continue;
    }

    try {
      const input: ProductInputParsed = parsed.data;
      if (existing) {
        await updateProduct(existing._id.toString(), input);
        result.updated++;
      } else {
        await createProduct(input);
        result.created++;
      }
    } catch (err) {
      result.errors.push({ row: firstRow, message: (err as Error).message });
    }
  }

  result.errors.sort((a, b) => a.row - b.row);
  return result;
}
