import { useState } from "react";
import { NavLink, Outlet, data, redirect, useLocation } from "react-router";
import {
  ArrowLeft,
  FolderTree,
  LayoutDashboard,
  LoaderCircle,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  Tags,
  TicketPercent,
  Truck,
  Upload,
  Users,
  X,
} from "lucide-react";
import { ADMIN_ROLES, type PublicUser } from "@dtp/shared";
import { Logo } from "~/components/layout/logo";
import { ThemeOptions } from "~/components/layout/theme-switch";
import { api } from "~/lib/api";
import { cn } from "~/lib/cn";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/layout";

/**
 * Runs in the browser so an expired access token can be refreshed first
 * (the refresh cookie is only sent to /api/v1/auth, not to page requests).
 */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const { user } = await api<{ user: PublicUser | null }>("/auth/session");
  if (!user) {
    const url = new URL(request.url);
    throw redirect(`/sign-in?redirect=${encodeURIComponent(url.pathname + url.search)}`);
  }
  if (!(ADMIN_ROLES as readonly string[]).includes(user.role)) {
    throw data({ message: "Your account doesn't have access to the dashboard." }, { status: 403 });
  }
  return { user };
}

// Run the guard on the first page load too, not only on client-side navigation.
clientLoader.hydrate = true as const;

export function HydrateFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <LoaderCircle className="size-8 animate-spin text-primary" aria-label="Loading dashboard" />
    </div>
  );
}

export const meta = () => seo({ title: "Dashboard", noindex: true });

const nav = [
  { to: "/admin", label: "Overview", Icon: LayoutDashboard, end: true },
  { to: "/admin/orders", label: "Orders", Icon: ShoppingBag, end: false },
  { to: "/admin/customers", label: "Customers", Icon: Users, end: true },
  { to: "/admin/products", label: "Products", Icon: Package, end: false },
  { to: "/admin/products/import", label: "CSV import", Icon: Upload, end: true },
  { to: "/admin/categories", label: "Categories", Icon: FolderTree, end: true },
  { to: "/admin/brands", label: "Brands", Icon: Tags, end: true },
  { to: "/admin/delivery-zones", label: "Delivery zones", Icon: Truck, end: true },
  { to: "/admin/coupons", label: "Discount codes", Icon: TicketPercent, end: true },
  { to: "/admin/settings", label: "Settings", Icon: Settings, end: true, adminOnly: true },
];

export interface AdminContext {
  user: PublicUser;
}

export default function AdminLayout({ loaderData }: Route.ComponentProps) {
  const { user } = loaderData;
  const location = useLocation();
  // Remember which page the menu was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === location.pathname;

  const links = (
    <nav aria-label="Dashboard" className="flex flex-col gap-1 p-3">
      {nav
        .filter((item) => !item.adminOnly || user.role === "admin")
        .map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium",
                isActive ? "bg-brand text-white" : "text-ink hover:bg-surface",
              )
            }
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      <NavLink
        to="/"
        className="mt-4 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-muted hover:bg-surface"
      >
        <ArrowLeft className="size-5" aria-hidden="true" /> Back to store
      </NavLink>
    </nav>
  );

  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[15rem_1fr]">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-card px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setOpenOn(open ? null : location.pathname)}
          aria-expanded={open}
          aria-controls="admin-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          className="-ml-2 inline-flex size-10 items-center justify-center rounded-lg hover:bg-surface"
        >
          {open ? (
            <X className="size-6" aria-hidden="true" />
          ) : (
            <Menu className="size-6" aria-hidden="true" />
          )}
        </button>
        <Logo className="h-7" />
      </header>
      {open && (
        <div id="admin-nav" className="border-b border-line bg-card lg:hidden">
          {links}
          <ThemeOptions className="px-4 pb-4" />
        </div>
      )}

      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-card lg:flex">
        <div className="border-b border-line p-4">
          <Logo className="h-8" />
        </div>
        <div className="flex-1 overflow-y-auto">{links}</div>
        <ThemeOptions className="border-t border-line px-4 pt-3 pb-1" />
        <p className="p-4 text-xs text-muted">
          Signed in as <span className="font-medium text-ink">{user.name}</span> ({user.role})
        </p>
      </aside>

      <main className="min-w-0 p-4 sm:p-6 lg:p-8">
        <Outlet context={{ user } satisfies AdminContext} />
      </main>
    </div>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const status = (error as { status?: number })?.status;
  const message =
    (error as { data?: { message?: string } })?.data?.message ??
    (error instanceof Error ? error.message : "Something went wrong.");
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-2xl text-primary">
        {status === 403 ? "No access" : "Dashboard error"}
      </h1>
      <p className="text-muted">{message}</p>
      <NavLink to="/" className="font-semibold text-primary hover:underline">
        Back to the store
      </NavLink>
    </div>
  );
}
