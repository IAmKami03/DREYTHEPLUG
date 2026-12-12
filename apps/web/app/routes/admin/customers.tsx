import { useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router";
import { Search } from "lucide-react";
import { ROLES, type AdminCustomer, type Role } from "@dtp/shared";
import { PageHeader, Panel, inputClass } from "~/components/admin/ui";
import { Alert } from "~/components/ui/alert";
import { useAdminCustomers, useSetRole, type AdminCustomersQuery } from "~/lib/admin-api";
import { cn } from "~/lib/cn";
import { useConfirm } from "~/components/ui/confirm-dialog";
import { toast } from "~/lib/toast";
import { formatPrice } from "~/lib/money";
import type { AdminContext } from "./layout";

const date = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-NG", { dateStyle: "medium" }) : "—";

const ROLE_LABELS: Record<Role, string> = { customer: "Customer", staff: "Staff", admin: "Admin" };

function RoleCell({ customer, canEdit }: { customer: AdminCustomer; canEdit: boolean }) {
  const setRole = useSetRole();
  const ask = useConfirm();
  if (!customer.userId) return <span className="text-muted">Guest</span>;
  if (!canEdit) return <span>{ROLE_LABELS[customer.role ?? "customer"]}</span>;
  return (
    <div>
      <label htmlFor={`role-${customer.userId}`} className="sr-only">
        Role for {customer.name}
      </label>
      <select
        id={`role-${customer.userId}`}
        value={customer.role ?? "customer"}
        disabled={setRole.isPending}
        onChange={async (e) => {
          const role = e.target.value as Role;
          const ok = await ask(
            role === "customer"
              ? {
                  title: `Remove ${customer.name}'s dashboard access?`,
                  message: "They keep their customer account and order history.",
                  confirmLabel: "Remove access",
                  tone: "danger",
                }
              : {
                  title: `Make ${customer.name} ${role === "admin" ? "an admin" : "staff"}?`,
                  message:
                    role === "admin"
                      ? "Admins can do everything staff can, and also change settings, bank details and refunds."
                      : "Staff can confirm payments and manage orders, but can't change settings or record refunds.",
                  confirmLabel: role === "admin" ? "Make admin" : "Make staff",
                },
          );
          if (ok) {
            setRole.mutate(
              { userId: customer.userId!, role },
              {
                onSuccess: () =>
                  toast.success(
                    role === "customer"
                      ? `${customer.name} no longer has dashboard access`
                      : `${customer.name} is now ${role === "admin" ? "an admin" : "staff"}`,
                    { description: "They'll see the change next time they sign in." },
                  ),
              },
            );
          }
        }}
        className={cn(inputClass, "h-9 w-auto")}
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABELS[r]}
          </option>
        ))}
      </select>
      {setRole.error && <p className="mt-1 text-xs text-danger">{setRole.error.message}</p>}
    </div>
  );
}

export default function AdminCustomers() {
  const { user } = useOutletContext<AdminContext>();
  const [params, setParams] = useSearchParams();
  const query: AdminCustomersQuery = {
    q: params.get("q") ?? undefined,
    type: (params.get("type") as AdminCustomersQuery["type"]) ?? "all",
    sort: (params.get("sort") as AdminCustomersQuery["sort"]) ?? "recent",
    page: Number(params.get("page")) || 1,
  };
  const [search, setSearch] = useState(query.q ?? "");
  const { data, isPending, error, isFetching } = useAdminCustomers(query);

  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in changes)) next.delete("page");
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title="Customers">
        Everyone with an account or an order, matched by email. Spend counts paid orders only.
      </PageHeader>

      <Panel>
        <div className="flex flex-col gap-3 md:flex-row">
          <form
            role="search"
            className="relative flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              update({ q: search.trim() || undefined });
            }}
          >
            <label htmlFor="customer-search" className="sr-only">
              Search customers
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              id="customer-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, email or phone"
              className={cn(inputClass, "pl-9")}
            />
          </form>
          <label className="flex items-center gap-2 text-sm">
            <span className="shrink-0">Show</span>
            <select
              value={query.type}
              onChange={(e) =>
                update({ type: e.target.value === "all" ? undefined : e.target.value })
              }
              className={cn(inputClass, "w-auto")}
            >
              <option value="all">Everyone</option>
              <option value="registered">With an account</option>
              <option value="guest">Guests only</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <span className="shrink-0">Sort by</span>
            <select
              value={query.sort}
              onChange={(e) =>
                update({ sort: e.target.value === "recent" ? undefined : e.target.value })
              }
              className={cn(inputClass, "w-auto")}
            >
              <option value="recent">Most recent</option>
              <option value="spent">Highest spend</option>
              <option value="orders">Most orders</option>
            </select>
          </label>
        </div>

        {error && (
          <div className="mt-4">
            <Alert tone="error">{error.message}</Alert>
          </div>
        )}

        <div
          role="region"
          aria-label="Customers (scrolls sideways)"
          tabIndex={0}
          className={cn(
            "relative mt-4 overflow-x-auto focus-visible:ring-2 focus-visible:ring-secondary focus-visible:outline-none",
            isFetching && "opacity-70",
          )}
        >
          <table className="w-full min-w-[44rem] text-left text-sm">
            <caption className="sr-only">Customers</caption>
            <thead className="border-b border-line text-xs text-muted uppercase">
              <tr>
                <th scope="col" className="py-2 pr-3 font-semibold">
                  Customer
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Orders
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  Spent
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  Last order
                </th>
                <th scope="col" className="py-2 pl-3 font-semibold">
                  Account
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isPending ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-muted">
                    Loading…
                  </td>
                </tr>
              ) : data?.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-muted">
                    No customers found.
                  </td>
                </tr>
              ) : (
                data?.items.map((c) => (
                  <tr key={c.email}>
                    <td className="py-3 pr-3">
                      <p className="font-medium">{c.name}</p>
                      <p className="text-xs break-all text-muted">{c.email}</p>
                      {c.phone && <p className="text-xs text-muted">{c.phone}</p>}
                    </td>
                    <td className="px-3 py-3">
                      {c.orders > 0 ? (
                        <Link
                          to={`/admin/orders?q=${encodeURIComponent(c.email)}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {c.orders}
                          <span className="sr-only"> orders from {c.name}</span>
                        </Link>
                      ) : (
                        0
                      )}
                      {c.orders > 0 && (
                        <span className="text-xs text-muted"> ({c.paidOrders} paid)</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums">
                      {formatPrice(c.totalSpent)}
                    </td>
                    <td className="px-3 py-3">{date(c.lastOrderAt)}</td>
                    <td className="py-3 pl-3">
                      <RoleCell
                        customer={c}
                        canEdit={user.role === "admin" && c.userId !== user.id}
                      />
                      {c.registeredAt && (
                        <p className="mt-1 text-xs text-muted">Joined {date(c.registeredAt)}</p>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {data && data.totalPages > 1 && (
          <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
            <button
              type="button"
              disabled={data.page <= 1}
              onClick={() => update({ page: String(data.page - 1) })}
              className="rounded-lg px-3 py-2 font-semibold text-primary hover:bg-surface disabled:text-muted"
            >
              Previous
            </button>
            <span className="text-muted">
              Page {data.page} of {data.totalPages} · {data.total} people
            </span>
            <button
              type="button"
              disabled={data.page >= data.totalPages}
              onClick={() => update({ page: String(data.page + 1) })}
              className="rounded-lg px-3 py-2 font-semibold text-primary hover:bg-surface disabled:text-muted"
            >
              Next
            </button>
          </nav>
        )}
      </Panel>
    </>
  );
}
