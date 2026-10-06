import { serverApi } from "~/lib/server-api.server";
import { site } from "~/lib/site";

interface SitemapData {
  products: { slug: string; updatedAt: string }[];
  categories: { slug: string; updatedAt: string }[];
  brands: { slug: string }[];
}

const STATIC_PATHS = [
  "/",
  "/about",
  "/contact",
  "/faq",
  "/track-order",
  "/policies/returns",
  "/policies/warranty",
  "/policies/shipping",
  "/policies/privacy",
  "/policies/terms",
];

const escapeXml = (s: string) =>
  s.replace(
    /[<>&'"]/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!,
  );

function urlEntry(path: string, lastmod?: string) {
  return `  <url><loc>${escapeXml(`${site.url}${path}`)}</loc>${lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : ""}</url>`;
}

/** /sitemap.xml — every indexable page, generated from the live catalogue. */
export async function loader() {
  const data = await serverApi<SitemapData>("/catalog/sitemap");
  const urls = [
    ...STATIC_PATHS.map((p) => urlEntry(p)),
    ...data.categories.map((c) => urlEntry(`/category/${c.slug}`, c.updatedAt)),
    ...data.brands.map((b) => urlEntry(`/brand/${b.slug}`)),
    ...data.products.map((p) => urlEntry(`/product/${p.slug}`, p.updatedAt)),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
