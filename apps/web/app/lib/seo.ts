import type { MetaDescriptor } from "react-router";
import { site } from "./site";

interface SeoInput {
  title: string;
  description?: string;
  /** Path of the page, e.g. "/category/phones". Used for canonical and og:url. */
  path?: string;
  image?: string;
  type?: "website" | "product";
  noindex?: boolean;
}

/** Per-page title, description, canonical and Open Graph / Twitter tags. */
export function seo({
  title,
  description = site.tagline,
  path,
  image = "/brand/logo-mark.png",
  type = "website",
  noindex = false,
}: SeoInput): MetaDescriptor[] {
  const fullTitle = title === site.name ? title : `${title} | ${site.name}`;
  const url = path ? `${site.url}${path}` : undefined;
  const imageUrl = image.startsWith("http") ? image : `${site.url}${image}`;
  return [
    { title: fullTitle },
    { name: "description", content: description },
    ...(url ? [{ tagName: "link", rel: "canonical", href: url } as const] : []),
    ...(noindex ? [{ name: "robots", content: "noindex, nofollow" }] : []),
    { property: "og:site_name", content: site.name },
    { property: "og:title", content: fullTitle },
    { property: "og:description", content: description },
    { property: "og:type", content: type },
    ...(url ? [{ property: "og:url", content: url }] : []),
    { property: "og:image", content: imageUrl },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: fullTitle },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: imageUrl },
  ];
}
