import { Link, useOutletContext } from "react-router";
import { Heart, MapPin, Package, UserRound } from "lucide-react";
import { OrderCard } from "~/components/orders/order-card";
import { ButtonLink } from "~/components/ui/button";
import { useMyOrders, useWishlist } from "~/lib/account";
import type { AccountContext } from "./layout";

export default function AccountOverview() {
  const { user } = useOutletContext<AccountContext>();
  const orders = useMyOrders(1);
  const wishlist = useWishlist();
  const recent = orders.data?.items.slice(0, 3) ?? [];

  const tiles = [
    { to: "/account/orders", label: "Orders", value: orders.data?.total, Icon: Package },
    { to: "/account/wishlist", label: "Saved items", value: wishlist.data?.length, Icon: Heart },
    { to: "/account/addresses", label: "Addresses", Icon: MapPin },
    { to: "/account/details", label: "Account details", Icon: UserRound },
  ];

  return (
    <>
      <h1 className="font-display text-3xl">Hi, {user.name.split(" ")[0]}</h1>
      <p className="mt-1 text-muted">{user.email}</p>

      <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(({ to, label, value, Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex h-full flex-col gap-2 rounded-[var(--radius-card)] border border-line bg-white p-4 hover:border-secondary"
            >
              <Icon className="size-5 text-secondary" aria-hidden="true" />
              <span className="text-sm font-medium">{label}</span>
              {value !== undefined && <span className="text-2xl font-bold">{value}</span>}
            </Link>
          </li>
        ))}
      </ul>

      <section aria-labelledby="recent-orders" className="mt-8">
        <div className="flex items-center justify-between gap-3">
          <h2 id="recent-orders" className="text-lg font-semibold">
            Recent orders
          </h2>
          {(orders.data?.total ?? 0) > 3 && (
            <Link
              to="/account/orders"
              className="text-sm font-semibold text-primary hover:underline"
            >
              See all
            </Link>
          )}
        </div>
        {orders.isPending ? (
          <p className="mt-4 text-muted">Loading…</p>
        ) : recent.length === 0 ? (
          <div className="mt-4 rounded-[var(--radius-card)] bg-surface p-6 text-center">
            <p className="font-medium">No orders yet</p>
            <p className="mt-1 text-sm text-muted">
              Orders you place while signed in appear here, with receipts to download.
            </p>
            <ButtonLink to="/" className="mt-4">
              Start shopping
            </ButtonLink>
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {recent.map((o) => (
              <li key={o.id}>
                <OrderCard order={o} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
