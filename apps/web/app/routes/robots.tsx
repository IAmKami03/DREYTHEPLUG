import { site } from "~/lib/site";

/** /robots.txt — keep private and duplicate pages out of search engines. */
export function loader() {
  const body = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /account
Disallow: /cart
Disallow: /checkout
Disallow: /search
Disallow: /api/

Sitemap: ${site.url}/sitemap.xml
`;
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
