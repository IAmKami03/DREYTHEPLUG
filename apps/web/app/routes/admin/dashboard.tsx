import { Link, useSearchParams } from "react-router";
import {
  FileCheck2,
  Hourglass,
  PackageOpen,
  Plus,
  TrendingDown,
  TrendingUp,
  Truck,
} from "lucide-react";
import {
  PAYMENT_METHOD_LABELS,
  SALES_RANGES,
  SALES_RANGE_LABELS,
  type SalesOverview,
  type SalesRange,
} from "@dtp/shared";
import { PageHeader, Panel } from "~/components/admin/ui";
import { Alert } from "~/components/ui/alert";
import { ButtonLink } from "~/components/ui/button";
import { useAdminProducts, useSalesOverview } from "~/lib/admin-api";
import { cn } from "~/lib/cn";
import { formatPrice } from "~/lib/money";
import { bucketLabel, change } from "~/lib/sales";

function Stat({
  label,
  value,
  delta,
  sub,
}: {
  label: string;
  value: string;
  delta?: number;
  sub?: string;
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-card p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink tabular-nums">{value}</p>
      {delta !== undefined ? (
        <p
          className={cn(
            "mt-1 flex items-center gap-1 text-xs font-semibold",
            delta >= 0 ? "text-success" : "text-danger",
          )}
        >
          {delta >= 0 ? (
            <TrendingUp className="size-4" aria-hidden="true" />
          ) : (
            <TrendingDown className="size-4" aria-hidden="true" />
          )}
          {delta >= 0 ? "+" : ""}
          {delta}% vs previous period
        </p>
      ) : (
        sub && <p className="mt-1 text-xs text-muted">{sub}</p>
      )}
    </div>
  );
}

/** First, middle and last keys: enough to read the axis without crowding a phone screen. */
const axisKeys = (keys: string[]) =>
  [...new Set([keys[0], keys[Math.floor((keys.length - 1) / 2)], keys.at(-1)])].filter(
    (k): k is string => Boolean(k),
  );

function RevenueChart({ data }: { data: SalesOverview }) {
  const max = Math.max(1, ...data.series.map((p) => p.revenue));
  return (
    <Panel title="Revenue">
      {/* The bars are a visual summary; the table below carries the same figures for screen readers. */}
      <div aria-hidden="true">
        <div className="flex h-48 items-end gap-0.5 border-b border-line sm:gap-1">
          {data.series.map((p) => (
            <div
              key={p.key}
              className="group relative flex h-full flex-1 items-end"
              title={`${bucketLabel(p.key, data.bucket)}: ${formatPrice(p.revenue)} (${p.orders} orders)`}
            >
              <div
                className={cn(
                  "w-full rounded-t transition-colors",
                  p.revenue === 0 ? "bg-line" : "bg-secondary group-hover:bg-brand",
                )}
                style={{ height: `${Math.max(p.revenue === 0 ? 1 : 3, (p.revenue / max) * 100)}%` }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between gap-2 text-xs text-muted">
          {axisKeys(data.series.map((p) => p.key)).map((key) => (
            <span key={key}>{bucketLabel(key, data.bucket).replace("Week of ", "")}</span>
          ))}
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-primary">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto">
          <table className="w-full text-left">
            <caption className="sr-only">Revenue by {data.bucket}</caption>
            <thead className="text-xs text-muted uppercase">
              <tr>
                <th scope="col" className="py-1">
                  Period
                </th>
                <th scope="col" className="py-1 text-right">
                  Orders
                </th>
                <th scope="col" className="py-1 text-right">
                  Revenue
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.series.map((p) => (
                <tr key={p.key}>
                  <td className="py-1">{bucketLabel(p.key, data.bucket)}</td>
                  <td className="py-1 text-right tabular-nums">{p.orders}</td>
                  <td className="py-1 text-right tabular-nums">{formatPrice(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  );
}

export default function AdminDashboard() {
  const [params, setParams] = useSearchParams();
  const range = (SALES_RANGES as readonly string[]).includes(params.get("range") ?? "")
    ? (params.get("range") as SalesRange)
    : "30d";
  const { data, isPending, error, isFetching } = useSalesOverview(range);
  const active = useAdminProducts({ status: "active" });
  const drafts = useAdminProducts({ status: "draft" });

  const attention = data
    ? [
        {
          label: "Proof received",
          value: data.attention.proofUploaded,
          to: "/admin/orders?paymentStatus=proof_uploaded",
          Icon: FileCheck2,
          urgent: data.attention.proofUploaded > 0,
        },
        {
          label: "Awaiting payment",
          value: data.attention.awaitingPayment,
          to: "/admin/orders?paymentStatus=awaiting_payment",
          Icon: Hourglass,
          urgent: false,
        },
        {
          label: "To fulfil",
          value: data.attention.toFulfil,
          to: "/admin/orders?paymentStatus=paid&fulfilmentStatus=processing",
          Icon: PackageOpen,
          urgent: data.attention.toFulfil > 0,
        },
        {
          label: "Shipped or ready",
          value: data.attention.inTransit,
          to: "/admin/orders?fulfilmentStatus=shipped",
          Icon: Truck,
          urgent: false,
        },
      ]
    : [];

  return (
    <>
      <PageHeader
        title="Overview"
        actions={
          <ButtonLink to="/admin/products/new">
            <Plus className="size-4" aria-hidden="true" /> Add product
          </ButtonLink>
        }
      />

      {attention.length > 0 && (
        <section aria-labelledby="attention" className="mb-6">
          <h2 id="attention" className="mb-3 text-base font-semibold">
            Needs attention
          </h2>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {attention.map(({ label, value, to, Icon, urgent }) => (
              <li key={label}>
                <Link
                  to={to}
                  className={cn(
                    "flex h-full items-center gap-3 rounded-[var(--radius-card)] border bg-card p-4 hover:border-secondary",
                    urgent ? "border-primary" : "border-line",
                  )}
                >
                  <Icon
                    className={cn("size-6 shrink-0", urgent ? "text-primary" : "text-muted")}
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block text-2xl font-bold tabular-nums">{value}</span>
                    <span className="text-sm text-muted">{label}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="sales">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="sales" className="text-base font-semibold">
            Sales
          </h2>
          <div
            className="relative flex gap-1 overflow-x-auto rounded-xl bg-card p-1"
            role="group"
            aria-label="Period"
          >
            {SALES_RANGES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={range === r}
                onClick={() => setParams(r === "30d" ? {} : { range: r }, { replace: true })}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap",
                  range === r ? "bg-brand text-white" : "text-ink hover:bg-surface",
                )}
              >
                {SALES_RANGE_LABELS[r]}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <Alert tone="error">{error.message}</Alert>
        ) : isPending ? (
          <p className="text-muted">Loading sales…</p>
        ) : (
          <div className={cn("space-y-6", isFetching && "opacity-70")}>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat
                label="Revenue"
                value={formatPrice(data.revenue)}
                delta={change(data.revenue, data.previous.revenue)}
                sub="No sales in the previous period"
              />
              <Stat
                label="Paid orders"
                value={String(data.orders)}
                delta={change(data.orders, data.previous.orders)}
                sub="No orders in the previous period"
              />
              <Stat label="Average order" value={formatPrice(data.averageOrderValue)} />
              <Stat
                label="Refunds"
                value={formatPrice(data.refunds.amount)}
                sub={`${data.refunds.count} order${data.refunds.count === 1 ? "" : "s"}`}
              />
            </div>

            <RevenueChart data={data} />

            <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
              <Panel title="Top products">
                {data.topProducts.length === 0 ? (
                  <p className="text-sm text-muted">No paid orders in this period yet.</p>
                ) : (
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Top products by revenue</caption>
                    <thead className="text-xs text-muted uppercase">
                      <tr>
                        <th scope="col" className="py-2">
                          Product
                        </th>
                        <th scope="col" className="py-2 text-right">
                          Sold
                        </th>
                        <th scope="col" className="py-2 text-right">
                          Revenue
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {data.topProducts.map((p) => (
                        <tr key={p.productId}>
                          <td className="py-2 pr-3">
                            <Link
                              to={`/admin/products/${p.productId}`}
                              className="font-medium hover:text-primary"
                            >
                              {p.name}
                            </Link>
                          </td>
                          <td className="py-2 text-right tabular-nums">{p.quantity}</td>
                          <td className="py-2 text-right tabular-nums">{formatPrice(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <p className="mt-3 text-xs text-muted">
                  Revenue here is before discounts and delivery.
                </p>
              </Panel>
              <Panel title="By payment method">
                {data.paymentMethods.length === 0 ? (
                  <p className="text-sm text-muted">Nothing yet.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {data.paymentMethods.map((m) => (
                      <li key={m.method} className="flex justify-between gap-3">
                        <span>
                          {PAYMENT_METHOD_LABELS[m.method]}{" "}
                          <span className="text-muted">({m.orders})</span>
                        </span>
                        <span className="font-medium tabular-nums">{formatPrice(m.revenue)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-5 border-t border-line pt-4 text-sm">
                  <p className="font-medium">Catalogue</p>
                  <p className="mt-1 text-muted">
                    <Link
                      to="/admin/products?status=active"
                      className="text-primary hover:underline"
                    >
                      {active.data?.total ?? "–"} live
                    </Link>{" "}
                    ·{" "}
                    <Link
                      to="/admin/products?status=draft"
                      className="text-primary hover:underline"
                    >
                      {drafts.data?.total ?? "–"} drafts
                    </Link>
                  </p>
                </div>
              </Panel>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
