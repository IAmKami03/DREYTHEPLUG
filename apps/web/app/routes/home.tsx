import type { ReactNode } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  BadgeCheck,
  type LucideIcon,
  MessageCircle,
  ShieldCheck,
  Truck,
} from "lucide-react";
import type { HomeResponse, ProductSummary } from "@dtp/shared";
import { BrandMark } from "~/components/catalog/brand-mark";
import { ProductGrid } from "~/components/catalog/product-card";
import { CategoryIcon } from "~/components/catalog/product-image";
import { ButtonLink } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { seo } from "~/lib/seo";
import { serverApi } from "~/lib/server-api.server";
import { site } from "~/lib/site";
import type { Route } from "./+types/home";

export async function loader() {
  return serverApi<HomeResponse>("/catalog/home");
}

export function headers() {
  return { "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300" };
}

export const meta = () =>
  seo({
    title: site.name,
    description:
      "Shop new, UK-used, US-used and refurbished phones, laptops, tablets, accessories and gaming gear with warranty and fast delivery across Nigeria.",
    path: "/",
  });

const promises: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: ShieldCheck, title: "Warranty included", text: "Every device is covered." },
  { Icon: BadgeCheck, title: "Tested & genuine", text: "Checked before it ships." },
  { Icon: Truck, title: "Fast delivery", text: "Nationwide, or pick up in store." },
  { Icon: MessageCircle, title: "Real support", text: "Chat with us on WhatsApp." },
];

function Section({
  id,
  title,
  viewAll,
  children,
  className,
}: {
  id: string;
  title: string;
  viewAll?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={className ?? "py-10 sm:py-12"}>
      <Container>
        <div className="mb-6 flex items-end justify-between gap-4">
          <h2 id={id} className="font-display text-2xl">
            {title}
          </h2>
          {viewAll && (
            <Link
              to={viewAll}
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              View all <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
        </div>
        {children}
      </Container>
    </section>
  );
}

function Rail({
  id,
  title,
  products,
  viewAll,
}: {
  id: string;
  title: string;
  products: ProductSummary[];
  viewAll: string;
}) {
  if (products.length === 0) return null;
  return (
    <Section id={id} title={title} viewAll={viewAll}>
      <ProductGrid products={products.slice(0, 4)} />
    </Section>
  );
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { featured, newArrivals, bestsellers, categories, brands } = loaderData;
  return (
    <>
      <section className="relative overflow-hidden bg-brand-gradient text-white">
        {/* Darkening layer keeps white text at WCAG AA contrast over the lighter end of the gradient. */}
        <div
          className="absolute inset-0 bg-primary/60 md:bg-transparent md:bg-linear-to-r md:from-primary/90 md:via-primary/70 md:to-transparent"
          aria-hidden="true"
        />
        <Container className="relative py-16 sm:py-24">
          <div className="max-w-xl">
            <p className="text-sm font-semibold tracking-wide uppercase">
              New &amp; certified pre-owned
            </p>
            <h1 className="mt-3 font-display text-4xl leading-tight sm:text-5xl">
              Get plugged in to the latest gadgets
            </h1>
            <p className="mt-4 text-lg">
              Phones, laptops, tablets and accessories at honest prices, with warranty on every
              device.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/category/phones" size="lg" variant="inverse">
                Shop phones
              </ButtonLink>
              <ButtonLink to="/category/laptops" size="lg" variant="outline-inverse">
                Shop laptops
              </ButtonLink>
            </div>
          </div>
        </Container>
      </section>

      <section aria-labelledby="promises" className="border-b border-line">
        <h2 id="promises" className="sr-only">
          Why shop with us
        </h2>
        <Container className="grid grid-cols-2 gap-6 py-8 lg:grid-cols-4">
          {promises.map(({ Icon, title, text }) => (
            <div key={title} className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-sm text-muted">{text}</p>
              </div>
            </div>
          ))}
        </Container>
      </section>

      {featured.length > 0 && (
        <Section
          id="featured"
          title="Featured deals"
          viewAll="/search?featured=true"
          className="py-10 sm:py-12"
        >
          <ProductGrid products={featured.slice(0, 8)} priorityCount={2} />
        </Section>
      )}

      <Section id="shop-by-category" title="Shop by category" className="bg-surface py-10 sm:py-12">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
          {categories.map((c) => {
            return (
              <li key={c.id}>
                <Link
                  to={`/category/${c.slug}`}
                  className="group flex h-full flex-col items-center gap-3 rounded-[var(--radius-card)] border border-transparent bg-white p-5 text-center transition-colors hover:border-secondary"
                >
                  <CategoryIcon
                    slug={c.slug}
                    className="size-9 text-primary group-hover:text-secondary"
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold">{c.name}</span>
                  <span className="text-xs text-muted">{c.productCount} products</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Rail
        id="new-arrivals"
        title="New arrivals"
        products={newArrivals}
        viewAll="/search?sort=newest"
      />
      <Rail
        id="bestsellers"
        title="Bestsellers"
        products={bestsellers}
        viewAll="/search?sort=bestselling"
      />

      {brands.length > 0 && (
        <Section id="shop-by-brand" title="Shop by brand">
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {brands.map((b) => (
              <li key={b.id}>
                <Link
                  to={`/brand/${b.slug}`}
                  className="flex h-24 items-center justify-center rounded-[var(--radius-card)] border border-line bg-white px-2 transition-colors hover:border-secondary"
                >
                  <BrandMark slug={b.slug} name={b.name} />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
