import { Link } from "react-router";
import {
  BadgeCheck,
  Cable,
  Gamepad2,
  Headphones,
  Laptop,
  type LucideIcon,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Tablet,
  Truck,
} from "lucide-react";
import { ButtonLink } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { mainCategories } from "~/lib/nav";
import { seo } from "~/lib/seo";
import { site } from "~/lib/site";

export const meta = () =>
  seo({
    title: site.name,
    description:
      "Shop new, UK-used, US-used and refurbished phones, laptops, tablets, accessories and gaming gear with warranty and fast delivery across Nigeria.",
    path: "/",
  });

const categoryIcons: Record<string, LucideIcon> = {
  Phones: Smartphone,
  Laptops: Laptop,
  Tablets: Tablet,
  Accessories: Cable,
  "Audio & Wearables": Headphones,
  Gaming: Gamepad2,
};

const promises: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: ShieldCheck, title: "Warranty included", text: "Every device is covered." },
  { Icon: BadgeCheck, title: "Tested & genuine", text: "Checked before it ships." },
  { Icon: Truck, title: "Fast delivery", text: "Nationwide, or pick up in store." },
  { Icon: MessageCircle, title: "Real support", text: "Chat with us on WhatsApp." },
];

export default function Home() {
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

      <section aria-labelledby="shop-by-category" className="py-12">
        <Container>
          <h2 id="shop-by-category" className="font-display text-2xl">
            Shop by category
          </h2>
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {mainCategories.map((c) => {
              const Icon = categoryIcons[c.label] ?? Smartphone;
              return (
                <li key={c.href}>
                  <Link
                    to={c.href}
                    className="group flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-transparent bg-surface p-6 text-center transition-colors hover:border-secondary"
                  >
                    <Icon
                      className="size-9 text-primary group-hover:text-secondary"
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold">{c.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Container>
      </section>
    </>
  );
}
