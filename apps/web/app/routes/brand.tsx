import type { Brand, ProductListResponse } from "@dtp/shared";
import { ListingPage } from "~/components/catalog/listing-page";
import { listingApiQuery } from "~/lib/catalog-params";
import { seo } from "~/lib/seo";
import { serverApi } from "~/lib/server-api.server";
import type { Route } from "./+types/brand";

export async function loader({ params, request }: Route.LoaderArgs) {
  const search = new URL(request.url).searchParams;
  search.delete("brand");
  const [brand, products] = await Promise.all([
    serverApi<Brand>(`/catalog/brands/${params.slug}`),
    serverApi<ProductListResponse>(
      `/catalog/products?${listingApiQuery(search, { brand: params.slug })}`,
    ),
  ]);
  return { brand, products };
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" };
}

export function meta({ loaderData, params }: Route.MetaArgs) {
  if (!loaderData) return seo({ title: "Brand not found", noindex: true });
  const { brand } = loaderData;
  return seo({
    title: `${brand.name} phones, laptops & gadgets`,
    description:
      brand.description ||
      `Shop genuine ${brand.name} devices at Dreytheplug, with warranty and fast delivery across Nigeria.`,
    path: `/brand/${params.slug}`,
  });
}

export default function BrandPage({ loaderData }: Route.ComponentProps) {
  const { brand, products } = loaderData;
  return (
    <ListingPage
      title={brand.name}
      description={brand.description}
      breadcrumbs={[
        { name: "Home", path: "/" },
        { name: brand.name, path: `/brand/${brand.slug}` },
      ]}
      data={products}
      hideFacets={["brand"]}
    />
  );
}
