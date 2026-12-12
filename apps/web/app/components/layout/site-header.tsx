import { useEffect } from "react";
import { Link, NavLink, useLocation } from "react-router";
import {
  Heart,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  ShoppingCart,
  Truck,
  User,
  X,
} from "lucide-react";
import { useMe } from "~/lib/auth";
import { cn } from "~/lib/cn";
import { mainCategories } from "~/lib/nav";
import { canUseDashboard } from "~/lib/roles";
import { cartCount as cartCountOf, useCartStore } from "~/stores/cart";
import { useUiStore } from "~/stores/ui";
import { Container } from "../ui/container";
import { Logo } from "./logo";
import { SearchForm } from "./search-form";
import { ThemeMenu } from "./theme-switch";

function AnnouncementBar() {
  return (
    <div className="bg-brand text-white">
      <Container className="flex h-9 items-center justify-center gap-6 text-xs font-medium sm:text-sm">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="size-4" aria-hidden="true" />
          Warranty on every device
        </span>
        <span className="hidden items-center gap-1.5 sm:inline-flex">
          <Truck className="size-4" aria-hidden="true" />
          Fast delivery nationwide
        </span>
      </Container>
    </div>
  );
}

const iconLink =
  // No display utility here: each use adds its own (inline-flex, or hidden sm:inline-flex),
  // because conflicting display classes resolve by stylesheet order.
  "text-ink hover:text-secondary hover:bg-surface relative size-11 shrink-0 items-center justify-center rounded-xl transition-colors";

export function SiteHeader() {
  const { data: user } = useMe();
  const { mobileMenuOpen, toggleMobileMenu, closeMobileMenu } = useUiStore();
  const location = useLocation();

  // Close the mobile menu after navigating.
  useEffect(() => {
    closeMobileMenu();
  }, [location.pathname, closeMobileMenu]);

  const cartItems = useCartStore((s) => cartCountOf(s.lines));
  const showAdmin = canUseDashboard(user?.role);

  return (
    // Solid (not translucent): the logo file has a white background, so see-through would show its edges.
    <header className="sticky top-0 z-30 bg-card">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <AnnouncementBar />
      <div className="border-b border-line">
        <Container className="flex h-16 items-center gap-2 sm:gap-4">
          <button
            type="button"
            className={cn(iconLink, "-ml-2 inline-flex lg:hidden")}
            onClick={toggleMobileMenu}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          >
            {mobileMenuOpen ? (
              <X className="size-6" aria-hidden="true" />
            ) : (
              <Menu className="size-6" aria-hidden="true" />
            )}
          </button>

          <Logo className="h-8 sm:h-9" />

          <SearchForm id="search-desktop" className="mx-4 hidden max-w-xl flex-1 md:block" />

          <nav aria-label="Account" className="ml-auto flex items-center gap-1">
            {showAdmin && (
              <Link
                to="/admin"
                className="mr-1 inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-surface px-2.5 text-sm font-semibold text-primary transition-colors hover:bg-brand hover:text-white sm:px-3.5"
              >
                <LayoutDashboard className="size-5" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Admin</span>
                <span className="sr-only"> dashboard</span>
              </Link>
            )}
            <ThemeMenu buttonClassName={cn(iconLink, "inline-flex")} />
            <Link
              to={user ? "/account" : "/sign-in"}
              className={cn(iconLink, "inline-flex")}
              aria-label={user ? "Your account" : "Sign in"}
            >
              <User className="size-6" aria-hidden="true" />
            </Link>
            <Link
              to="/account/wishlist"
              className={cn(iconLink, "hidden sm:inline-flex")}
              aria-label="Wishlist"
            >
              <Heart className="size-6" aria-hidden="true" />
            </Link>
            <Link
              to="/cart"
              className={cn(iconLink, "inline-flex")}
              aria-label={`Cart, ${cartItems} item${cartItems === 1 ? "" : "s"}`}
            >
              <ShoppingCart className="size-6" aria-hidden="true" />
              {cartItems > 0 && (
                <span className="absolute top-1 right-1 min-w-5 rounded-full bg-brand px-1 text-center text-[11px] leading-5 font-bold text-white">
                  {cartItems > 99 ? "99+" : cartItems}
                </span>
              )}
            </Link>
          </nav>
        </Container>

        <Container className="pb-3 md:hidden">
          <SearchForm id="search-mobile" />
        </Container>

        <nav aria-label="Categories" className="hidden border-t border-line lg:block">
          <Container className="flex h-12 items-center gap-1">
            {mainCategories.map((c) => (
              <NavLink
                key={c.href}
                to={c.href}
                className={({ isActive }) =>
                  cn(
                    "rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-surface hover:text-primary",
                    isActive ? "bg-surface text-primary" : "text-ink",
                  )
                }
              >
                {c.label}
              </NavLink>
            ))}
          </Container>
        </nav>
      </div>

      {mobileMenuOpen && (
        <nav
          id="mobile-menu"
          aria-label="Categories"
          className="border-b border-line bg-card lg:hidden"
        >
          <Container className="py-2">
            <ul className="divide-y divide-line">
              {mainCategories.map((c) => (
                <li key={c.href}>
                  <Link to={c.href} className="block py-3 text-base font-medium hover:text-primary">
                    {c.label}
                  </Link>
                </li>
              ))}
              {showAdmin && (
                <li>
                  <Link
                    to="/admin"
                    className="flex items-center gap-2 py-3 text-base font-semibold text-primary"
                  >
                    <LayoutDashboard className="size-5" aria-hidden="true" />
                    Admin dashboard
                  </Link>
                </li>
              )}
              <li>
                <Link
                  to="/track-order"
                  className="block py-3 text-base font-medium hover:text-primary"
                >
                  Track your order
                </Link>
              </li>
            </ul>
          </Container>
        </nav>
      )}
    </header>
  );
}
