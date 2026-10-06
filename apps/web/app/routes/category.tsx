import type { Category, ProductListResponse } from "@dtp/shared";
import { ListingPage } from "~/components/catalog/listing-page";
import { listingApiQuery } from "~/lib/catalog-params";
import { seo } from "~/lib/seo";
import { serverApi } from "~/lib/server-api.server";
import type { Route } from "./+types/category";

export async function loader({ params, request }: Route.LoaderArgs) {
  const search = new URL(request.url).searchParams;
  const [category, products] = await Promise.all([
    serverApi<Category>(`/catalog/categories/${params.slug}`),
    serverApi<ProductListResponse>(
      `/catalog/products?${listingApiQuery(search, { category: params.slug })}`,
    ),
  ]);
  return { category, products };
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" };
}

export function meta({ loaderData, params }: Route.MetaArgs) {
  if (!loaderData) return seo({ title: "Category not found", noindex: true });
  const { category } = loaderData;
  return seo({
    title: `${category.name} — buy online in Nigeria`,
    description:
      category.description ||
      `Shop ${category.name.toLowerCase()} at Dreytheplug: new, UK-used and refurbished, with warranty.`,
    path: `/category/${params.slug}`,
  });
}

export default function CategoryPage({ loaderData }: Route.ComponentProps) {
  const { category, products } = loaderData;
  return (
    <ListingPage
      title={category.name}
      description={category.description}
      breadcrumbs={[
        { name: "Home", path: "/" },
        { name: category.name, path: `/category/${category.slug}` },
      ]}
      data={products}
    />
  );
}
