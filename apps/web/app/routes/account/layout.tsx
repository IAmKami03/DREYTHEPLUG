import { NavLink, Outlet, redirect, useNavigate } from "react-router";
import {
  Heart,
  LayoutDashboard,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  MapPin,
  Package,
  UserRound,
} from "lucide-react";
import type { PublicUser } from "@dtp/shared";
import { Button } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { api } from "~/lib/api";
import { useLogout, useMe } from "~/lib/auth";
import { cn } from "~/lib/cn";
import { canUseDashboard } from "~/lib/roles";
import { seo } from "~/lib/seo";
import type { Route } from "./+types/layout";

/** Runs in the browser so an expired access token can be refreshed first (as in the admin). */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const { user } = await api<{ user: PublicUser | null }>("/auth/session");
  if (!user) {
    const url = new URL(request.url);
    throw redirect(`/sign-in?redirect=${encodeURIComponent(url.pathname + url.search)}`);
  }
  return { user };
}
clientLoader.hydrate = true as const;

export function HydrateFallback() {
  return (
    <Container className="flex justify-center py-20">
      <LoaderCircle
        className="size-8 animate-spin text-primary"
        aria-label="Loading your account"
      />
    </Container>
  );
}

export const meta = () => seo({ title: "Your account", noindex: true });

const nav = [
  { to: "/account", label: "Overview", Icon: LayoutGrid, end: true },
  { to: "/account/orders", label: "Orders", Icon: Package, end: false },
  { to: "/account/wishlist", label: "Wishlist", Icon: Heart, end: true },
  { to: "/account/addresses", label: "Addresses", Icon: MapPin, end: true },
  { to: "/account/details", label: "Account details", Icon: UserRound, end: true },
];

export interface AccountContext {
  user: PublicUser;
}

export default function AccountLayout({ loaderData }: Route.ComponentProps) {
  const navigate = useNavigate();
  const logout = useLogout();
  // Prefer the cached user, which updates after profile edits.
  const { data: me } = useMe();
  const user = me ?? loaderData.user;

  return (
    <Container className="py-8">
      <div className="grid gap-6 lg:grid-cols-[14rem_1fr] lg:gap-10">
        <aside className="min-w-0">
          <p className="hidden text-sm text-muted lg:block">Signed in as</p>
          <p className="hidden truncate font-semibold lg:block">{user.name}</p>
          <nav
            aria-label="Account"
            className="relative -mx-4 overflow-x-auto px-4 lg:mx-0 lg:mt-4 lg:px-0"
          >
            <ul className="flex gap-2 lg:flex-col lg:gap-1">
              {nav.map(({ to, label, Icon, end }) => (
                <li key={to} className="shrink-0">
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap",
                        isActive
                          ? "bg-brand text-white"
                          : "bg-surface text-ink hover:text-primary lg:bg-transparent",
                      )
                    }
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {label}
                  </NavLink>
                </li>
              ))}
              {canUseDashboard(user.role) && (
                <li className="shrink-0 lg:mt-2 lg:border-t lg:border-line lg:pt-3">
                  <NavLink
                    to="/admin"
                    className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-sm font-semibold whitespace-nowrap text-primary hover:bg-brand hover:text-white"
                  >
                    <LayoutDashboard className="size-4" aria-hidden="true" />
                    Admin dashboard
                  </NavLink>
                </li>
              )}
            </ul>
          </nav>
          <div className="mt-4 hidden lg:block">
            <Button
              variant="ghost"
              size="sm"
              loading={logout.isPending}
              onClick={() =>
                logout.mutate(undefined, { onSettled: () => navigate("/", { replace: true }) })
              }
            >
              <LogOut className="size-4" aria-hidden="true" /> Sign out
            </Button>
          </div>
        </aside>
        <div className="min-w-0">
          <Outlet context={{ user } satisfies AccountContext} />
          <Button
            variant="outline"
            className="mt-10 lg:hidden"
            loading={logout.isPending}
            onClick={() =>
              logout.mutate(undefined, { onSettled: () => navigate("/", { replace: true }) })
            }
          >
            <LogOut className="size-4" aria-hidden="true" /> Sign out
          </Button>
        </div>
      </div>
    </Container>
  );
}
