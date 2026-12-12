import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { FileCheck2, Search } from "lucide-react";
import type { FulfilmentStatus, PaymentStatus } from "@dtp/shared";
import { PageHeader, inputClass } from "~/components/admin/ui";
import { FulfilmentBadge, PaymentBadge } from "~/components/checkout/order-status";
import { Pagination } from "~/components/catalog/sort-and-pages";
import { Alert } from "~/components/ui/alert";
import { useAdminOrders } from "~/lib/admin-api";
import { cn } from "~/lib/cn";
import { formatPrice } from "~/lib/money";

const tabs: {
  label: string;
  paymentStatus?: PaymentStatus;
  fulfilmentStatus?: FulfilmentStatus;
}[] = [
  { label: "All" },
  { label: "Proof received", paymentStatus: "proof_uploaded" },
  { label: "Awaiting payment", paymentStatus: "awaiting_payment" },
  { label: "To fulfil", paymentStatus: "paid", fulfilmentStatus: "processing" },
  { label: "Shipped", fulfilmentStatus: "shipped" },
  { label: "Ready for pickup", fulfilmentStatus: "ready_for_pickup" },
  { label: "Delivered", fulfilmentStatus: "delivered" },
  { label: "Refunded", paymentStatus: "refunded" },
  { label: "Expired", paymentStatus: "expired" },
];

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export default function AdminOrders() {
  const [params, setParams] = useSearchParams();
  const paymentStatus = (params.get("paymentStatus") as PaymentStatus | null) ?? undefined;
  const fulfilmentStatus = (params.get("fulfilmentStatus") as FulfilmentStatus | null) ?? undefined;
  const q = params.get("q") ?? "";
  const page = Number(params.get("page") ?? 1);
  const [search, setSearch] = useState(q);
  const { data, isPending, error } = useAdminOrders({ q, paymentStatus, fulfilmentStatus, page });

  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    next.delete("page");
    setParams(next);
  };

  return (
    <>
      <PageHeader title="Orders">
        Bank transfers with uploaded proof are waiting for you to confirm.
      </PageHeader>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="relative flex gap-1 overflow-x-auto rounded-xl bg-card p-1"
          role="tablist"
          aria-label="Payment status"
        >
          {tabs.map((t) => (
            <button
              key={t.label}
              type="button"
              role="tab"
              aria-selected={
                paymentStatus === t.paymentStatus && fulfilmentStatus === t.fulfilmentStatus
              }
              onClick={() =>
                update({ paymentStatus: t.paymentStatus, fulfilmentStatus: t.fulfilmentStatus })
              }
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap",
                paymentStatus === t.paymentStatus && fulfilmentStatus === t.fulfilmentStatus
                  ? "bg-brand text-white"
                  : "text-ink hover:bg-surface",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: search.trim() || undefined });
          }}
          className="relative lg:w-80"
        >
          <label htmlFor="order-search" className="sr-only">
            Search orders
          </label>
          <input
            id="order-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Reference, name, email or phone"
            className={cn(inputClass, "pr-10")}
          />
          <Search
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
        </form>
      </div>

      {error && <Alert tone="error">{error.message}</Alert>}

      <div
        role="region"
        aria-label="Orders (scrolls sideways)"
        tabIndex={0}
        className="relative overflow-x-auto rounded-[var(--radius-card)] border border-line bg-card focus-visible:ring-2 focus-visible:ring-secondary focus-visible:outline-none"
      >
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-line bg-surface text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th scope="col" className="px-4 py-3">
                Order
              </th>
              <th scope="col" className="px-4 py-3">
                Customer
              </th>
              <th scope="col" className="px-4 py-3">
                Total
              </th>
              <th scope="col" className="px-4 py-3">
                Payment
              </th>
              <th scope="col" className="px-4 py-3">
                Fulfilment
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {isPending && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-muted">
                  No orders found.
                </td>
              </tr>
            )}
            {data?.items.map((o) => (
              <tr
                key={o.id}
                className={cn(
                  "hover:bg-surface/50",
                  o.paymentStatus === "proof_uploaded" && "bg-surface/60",
                )}
              >
                <td className="px-4 py-3">
                  <Link
                    to={`/admin/orders/${o.id}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {o.reference}
                  </Link>
                  <p className="text-xs text-muted">{when(o.createdAt)}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium">{o.customer.name}</p>
                  <p className="text-xs text-muted">{o.customer.phone}</p>
                </td>
                <td className="px-4 py-3 font-medium tabular-nums">{formatPrice(o.total)}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5">
                    <PaymentBadge status={o.paymentStatus} />
                    {o.hasTransferProof && o.paymentStatus === "proof_uploaded" && (
                      <FileCheck2 className="size-4 text-primary" aria-label="Proof uploaded" />
                    )}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <FulfilmentBadge status={o.fulfilmentStatus} deliveryMethod={o.deliveryMethod} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && <Pagination page={data.page} totalPages={data.totalPages} />}
    </>
  );
}
