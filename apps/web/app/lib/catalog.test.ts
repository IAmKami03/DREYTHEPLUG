// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { AdminProduct, ProductDetail } from "@dtp/shared";
import { pageList } from "~/components/catalog/sort-and-pages";
import {
  activeFilterCount,
  clearFilters,
  listingApiQuery,
  setParam,
  toggleValue,
} from "./catalog-params";
import { imageSrcSet, imageUrl } from "./images";
import { jsonLdScript, productJsonLd } from "./jsonld";
import { emptyProductForm, formToInput, productToForm, validateProductForm } from "./product-form";

const p = (s: string) => new URLSearchParams(s);

describe("filter URLs", () => {
  it("toggles values in a comma list and resets the page", () => {
    expect(toggleValue(p("brand=apple&page=3"), "brand", "samsung")).toBe("?brand=apple%2Csamsung");
    expect(toggleValue(p("brand=apple,samsung"), "brand", "apple")).toBe("?brand=samsung");
    expect(toggleValue(p("brand=apple"), "brand", "apple")).toBe("?");
  });

  it("sets single params, keeping page only when paginating", () => {
    expect(setParam(p("sort=newest&page=2"), "sort", "price_asc")).toBe("?sort=price_asc");
    expect(setParam(p("sort=newest"), "page", "2")).toBe("?sort=newest&page=2");
  });

  it("clears filters but keeps the search and sort", () => {
    expect(clearFilters(p("q=iphone&brand=apple&sort=newest&minPrice=5"))).toBe(
      "?q=iphone&sort=newest",
    );
  });

  it("counts active filters", () => {
    expect(activeFilterCount(p("brand=apple,samsung&storage=256GB&minPrice=1&inStock=true"))).toBe(
      5,
    );
  });

  it("builds the API query from allowed params plus the page context", () => {
    const q = listingApiQuery(p("brand=apple&evil=1&page=2&category=hack"), { category: "phones" });
    expect(q).toBe("page=2&brand=apple&category=phones");
  });
});

describe("pagination", () => {
  it("shows all pages when there are few", () => {
    expect(pageList(2, 5)).toEqual([1, 2, 3, 4, 5]);
  });
  it("collapses long ranges with ellipses", () => {
    expect(pageList(6, 12)).toEqual([1, "…", 5, 6, 7, "…", 12]);
    expect(pageList(1, 12)).toEqual([1, 2, "…", 12]);
  });
});

describe("images", () => {
  const url = "https://res.cloudinary.com/demo/image/upload/v1/dreytheplug/products/a.jpg";
  it("adds Cloudinary resize and format transformations", () => {
    expect(imageUrl(url, 400)).toBe(
      "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_400/v1/dreytheplug/products/a.jpg",
    );
    expect(imageSrcSet(url, [200, 400])).toContain("w_200/v1/dreytheplug/products/a.jpg 200w");
  });
  it("leaves other URLs alone", () => {
    expect(imageUrl("https://example.com/a.jpg", 400)).toBe("https://example.com/a.jpg");
    expect(imageSrcSet("https://example.com/a.jpg", [200])).toBeUndefined();
  });
});

const detail: ProductDetail = {
  id: "1",
  slug: "iphone-16",
  name: "iPhone 16 </script><script>alert(1)</script>",
  brand: { id: "b", name: "Apple", slug: "apple" },
  category: { id: "c", name: "Phones", slug: "phones" },
  condition: "uk_used",
  minPrice: 100_000_00,
  inStock: true,
  featured: false,
  ratingAvg: 4.5,
  ratingCount: 2,
  shortDescription: "Short",
  description: "Long",
  warranty: "6 months",
  images: [],
  specs: [],
  variants: [
    { id: "v1", sku: "A", price: 120_000_00, salePrice: 100_000_00, stock: 2, isActive: true },
    { id: "v2", sku: "B", price: 150_000_00, stock: 0, isActive: true },
  ],
  tags: [],
  updatedAt: new Date().toISOString(),
};

describe("JSON-LD", () => {
  it("describes the product with one offer per variant", () => {
    const ld = productJsonLd(detail, "/product/iphone-16");
    expect(ld.offers).toEqual([
      expect.objectContaining({
        sku: "A",
        price: "100000.00",
        priceCurrency: "NGN",
        availability: "https://schema.org/InStock",
        itemCondition: "https://schema.org/UsedCondition",
      }),
      expect.objectContaining({ sku: "B", availability: "https://schema.org/OutOfStock" }),
    ]);
    expect(ld.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.5,
      reviewCount: 2,
    });
  });

  it("can't break out of the script tag", () => {
    const html = jsonLdScript(productJsonLd(detail, "/product/x"));
    expect(html).not.toContain("</script>");
    expect(JSON.parse(html).name).toBe(detail.name);
  });
});

describe("admin product form", () => {
  it("converts naira text to kobo and back", () => {
    const values = {
      ...emptyProductForm(),
      name: "Test",
      brand: "a".repeat(24),
      category: "b".repeat(24),
      tags: " iPhone, 5G ,, ",
      specs: [
        { key: "Display", value: "6.1" },
        { key: "", value: "" },
      ],
      variants: [
        {
          sku: "abc-1",
          storage: "128GB",
          ram: "",
          colour: "Black",
          price: "₦1,250,000.50",
          salePrice: "",
          stock: "3",
          isActive: true,
        },
      ],
    };
    const input = formToInput(values);
    expect(input.variants[0]).toMatchObject({ price: 125_000_050, salePrice: undefined, stock: 3 });
    expect(input.tags).toEqual(["iPhone", "5G"]);
    expect(input.specs).toEqual([{ key: "Display", value: "6.1" }]); // blank row dropped
    expect(validateProductForm(values)).toBeNull();

    const back = productToForm({
      ...detail,
      status: "active",
      totalStock: 2,
      createdAt: "",
    } as AdminProduct);
    expect(back.variants[0]).toMatchObject({ price: "120000", salePrice: "100000", stock: "2" });
  });

  it("reports errors under the form's field names", () => {
    const errors = validateProductForm({
      ...emptyProductForm(),
      variants: [
        {
          sku: "",
          storage: "",
          ram: "",
          colour: "",
          price: "abc",
          salePrice: "",
          stock: "",
          isActive: true,
        },
      ],
    });
    expect(errors).toMatchObject({
      name: "Enter a name",
      brand: "Invalid id",
      "variants.0.sku": "Enter a SKU",
      "variants.0.price": expect.any(String),
      "variants.0.stock": "Enter stock",
    });
  });
});
