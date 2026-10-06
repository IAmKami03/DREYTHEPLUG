import type { ProductListResponse } from "@dtp/shared";
import { ListingPage } from "~/components/catalog/listing-page";
import { listingApiQuery } from "~/lib/catalog-params";
import { seo } from "~/lib/seo";
import { serverApi } from "~/lib/server-api.server";
import type { Route } from "./+types/search";

export async function loader({ request }: Route.LoaderArgs) {
  const search = new URL(request.url).searchParams;
  const q = (search.get("q") ?? "").trim().slice(0, 100);
  const featured = search.get("featured") === "true";
  const products = await serverApi<ProductListResponse>(
    `/catalog/products?${listingApiQuery(search, {})}`,
  );
  return { q, featured, products };
}

function titleFor(q: string, featured: boolean) {
  if (q) return `Results for “${q}”`;
  return featured ? "Featured deals" : "All products";
}

export function meta({ loaderData }: Route.MetaArgs) {
  // Search result pages shouldn't be indexed.
  return seo({
    title: loaderData ? titleFor(loaderData.q, loaderData.featured).replace(/[“”]/g, "") : "Search",
    noindex: true,
  });
}

export default function SearchPage({ loaderData }: Route.ComponentProps) {
  const { q, featured, products } = loaderData;
  return (
    <ListingPage
      title={titleFor(q, featured)}
      breadcrumbs={[
        { name: "Home", path: "/" },
        { name: "Search", path: "/search" },
      ]}
      data={products}
      hasQuery={Boolean(q)}
      emptyMessage={
        q ? <>No results for “{q}”. Try a shorter search, like a brand or model name.</> : undefined
      }
    />
  );
}
