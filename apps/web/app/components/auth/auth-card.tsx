import type { ReactNode } from "react";
import { Link } from "react-router";
import {
  BadgeCheck,
  Heart,
  Landmark,
  PackageSearch,
  ReceiptText,
  ShieldCheck,
  Truck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "~/lib/cn";
import { Container } from "../ui/container";

type AuthTab = "sign-in" | "sign-up";

const perks: { Icon: LucideIcon; title: string; text: string }[] = [
  { Icon: PackageSearch, title: "Track every order", text: "From payment to your doorstep." },
  { Icon: ReceiptText, title: "Receipts on hand", text: "Download PDF receipts any time." },
  { Icon: Heart, title: "Save your favourites", text: "Keep a wishlist of gadgets you love." },
];

const promises: { Icon: LucideIcon; label: string }[] = [
  { Icon: ShieldCheck, label: "Warranty on every device" },
  { Icon: Landmark, label: "Pay by bank transfer" },
  { Icon: Truck, label: "Nationwide delivery" },
];

/** Brand panel beside the sign-in / sign-up form (below it on small screens). */
function BrandPanel() {
  return (
    <section
      aria-label="Why have a Dreytheplug account"
      className="relative isolate overflow-hidden rounded-[var(--radius-card)] bg-brand-gradient-strong p-6 text-white sm:p-8 lg:p-10"
    >
      {/* Soft light shapes for depth; purely decorative. */}
      <div
        aria-hidden="true"
        className="absolute -top-24 -right-24 -z-10 size-72 rounded-full bg-card/10 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-32 -left-20 -z-10 size-80 rounded-full bg-accent/30 blur-3xl"
      />

      <p className="inline-flex items-center gap-1.5 rounded-full bg-card/15 px-3 py-1 text-xs font-semibold tracking-wide uppercase">
        <BadgeCheck className="size-4" aria-hidden="true" />
        Dreytheplug account
      </p>
      <h2 className="mt-5 font-display text-2xl leading-tight sm:text-3xl lg:text-4xl">
        Your gadgets, sorted.
      </h2>
      <p className="mt-3 max-w-sm text-sm text-white/90 sm:text-base">
        One account for your orders, receipts and wishlist. Checkout is faster too.
      </p>

      <ul className="mt-8 grid gap-5">
        {perks.map(({ Icon, title, text }) => (
          <li key={title} className="flex items-start gap-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-card/15 ring-1 ring-white/25">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="block text-sm text-white/90">{text}</span>
            </span>
          </li>
        ))}
      </ul>

      <ul className="mt-10 flex flex-wrap gap-2 border-t border-white/20 pt-6 text-xs font-medium sm:text-sm">
        {promises.map(({ Icon, label }) => (
          <li
            key={label}
            className="inline-flex items-center gap-1.5 rounded-full bg-card/10 px-3 py-1.5"
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Switches between sign-in and sign-up, keeping where to go afterwards. */
function AuthTabs({ active, redirectTo }: { active: AuthTab; redirectTo: string }) {
  const query = redirectTo === "/" ? "" : `?redirect=${encodeURIComponent(redirectTo)}`;
  const tabs: { id: AuthTab; label: string; to: string }[] = [
    { id: "sign-in", label: "Sign in", to: `/sign-in${query}` },
    { id: "sign-up", label: "Create account", to: `/sign-up${query}` },
  ];
  return (
    <nav aria-label="Sign in or create an account" className="mb-6">
      <ul className="grid grid-cols-2 gap-1 rounded-xl bg-surface p-1">
        {tabs.map((t) => (
          <li key={t.id}>
            <Link
              to={t.to}
              replace
              aria-current={t.id === active ? "page" : undefined}
              className={cn(
                "flex h-10 items-center justify-center rounded-lg text-sm font-semibold transition-colors",
                t.id === active
                  ? "bg-card text-primary shadow-sm"
                  : "text-muted hover:text-primary",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface AuthCardProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Sign-in and sign-up: show the tabs and the brand panel. */
  tab?: { active: AuthTab; redirectTo: string };
  /** Icon above the title on the simple (password) layout. */
  icon?: LucideIcon;
}

export function AuthCard({ title, subtitle, children, footer, tab, icon: Icon }: AuthCardProps) {
  const card = (
    <div className="rounded-[var(--radius-card)] border border-line bg-card p-6 shadow-xl shadow-primary/10 sm:p-8">
      {tab && <AuthTabs active={tab.active} redirectTo={tab.redirectTo} />}
      {Icon && (
        <span className="mb-5 flex size-12 items-center justify-center rounded-2xl bg-brand-gradient-strong text-white shadow-sm">
          <Icon className="size-6" aria-hidden="true" />
        </span>
      )}
      <h1 className="font-display text-2xl sm:text-[1.75rem]">{title}</h1>
      {subtitle && <p className="mt-2 text-sm text-muted sm:text-base">{subtitle}</p>}
      <div className="mt-6">{children}</div>
      {footer && (
        <div className="mt-6 border-t border-line pt-5 text-center text-sm text-muted">
          {footer}
        </div>
      )}
    </div>
  );

  if (!tab) {
    return (
      <div className="bg-gradient-to-b from-surface to-background">
        <Container className="max-w-md py-10 sm:py-16">{card}</Container>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-b from-surface to-background">
      <Container className="max-w-6xl py-6 sm:py-10 lg:py-14">
        <div className="grid items-stretch gap-6 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
          {/* Form first in reading order and on phones; the panel moves left on wide screens. */}
          <div className="mx-auto w-full max-w-md self-center lg:order-2">{card}</div>
          <div className="lg:order-1">
            <BrandPanel />
          </div>
        </div>
      </Container>
    </div>
  );
}
