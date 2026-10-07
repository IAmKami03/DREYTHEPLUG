import { Link, useSearchParams } from "react-router";
import { OrderCard } from "~/components/orders/order-card";
import { Alert } from "~/components/ui/alert";
import { ButtonLink } from "~/components/ui/button";
import { useMyOrders } from "~/lib/account";

export default function AccountOrders() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const { data, isPending, error } = useMyOrders(page);

  return (
    <>
      <h1 className="font-display text-2xl">Your orders</h1>
      <p className="mt-1 text-sm text-muted">
        Ordered as a guest? Use{" "}
        <Link to="/track-order" className="font-semibold text-primary hover:underline">
          order tracking
        </Link>{" "}
        or the link in your order email.
      </p>
      <div className="mt-6">
        {isPending ? (
          <p className="text-muted">Loading…</p>
        ) : error ? (
          <Alert tone="error">{error.message}</Alert>
        ) : data.items.length === 0 ? (
          <div className="rounded-[var(--radius-card)] bg-surface p-6 text-center">
            <p className="font-medium">No orders yet</p>
            <ButtonLink to="/" className="mt-4">
              Start shopping
            </ButtonLink>
          </div>
        ) : (
          <>
            <ul className="space-y-3">
              {data.items.map((o) => (
                <li key={o.id}>
                  <OrderCard order={o} />
                </li>
              ))}
            </ul>
            {data.totalPages > 1 && (
              <nav
                aria-label="Pages"
                className="mt-6 flex items-center justify-between gap-3 text-sm"
              >
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setParams({ page: String(page - 1) })}
                  className="rounded-lg px-3 py-2 font-semibold text-primary hover:bg-surface disabled:text-muted"
                >
                  Newer
                </button>
                <span className="text-muted">
                  Page {page} of {data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setParams({ page: String(page + 1) })}
                  className="rounded-lg px-3 py-2 font-semibold text-primary hover:bg-surface disabled:text-muted"
                >
                  Older
                </button>
              </nav>
            )}
          </>
        )}
      </div>
    </>
  );
}
