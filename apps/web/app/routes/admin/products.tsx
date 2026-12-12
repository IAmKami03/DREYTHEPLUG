import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Archive, Pencil, Plus, RotateCcw, Search, Upload } from "lucide-react";
import { PRODUCT_CONDITION_LABELS, type ProductStatus } from "@dtp/shared/core";
import { PageHeader, StatusPill, inputClass } from "~/components/admin/ui";
import { ProductImage } from "~/components/catalog/product-image";
import { Pagination } from "~/components/catalog/sort-and-pages";
import { Alert } from "~/components/ui/alert";
import { ButtonLink } from "~/components/ui/button";
import { useAdminProducts, useSetProductStatus } from "~/lib/admin-api";
import { cn } from "~/lib/cn";
import { useConfirm } from "~/components/ui/confirm-dialog";
import { toast, toastError } from "~/lib/toast";
import { formatPrice } from "~/lib/money";

const tabs: { label: string; value?: ProductStatus }[] = [
  { label: "All" },
  { label: "Active", value: "active" },
  { label: "Drafts", value: "draft" },
  { label: "Archived", value: "archived" },
];

export default function AdminProducts() {
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") as ProductStatus | null) ?? undefined;
  const page = Number(params.get("page") ?? 1);
  const q = params.get("q") ?? "";
  const [search, setSearch] = useState(q);
  const { data, isPending, error } = useAdminProducts({ q, status, page });
  const setStatus = useSetProductStatus();
  const ask = useConfirm();

  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in changes)) next.delete("page");
    setParams(next);
  };

  return (
    <>
      <PageHeader
        title="Products"
        actions={
          <>
            <ButtonLink to="/admin/products/import" variant="outline">
              <Upload className="size-4" aria-hidden="true" /> Import CSV
            </ButtonLink>
            <ButtonLink to="/admin/products/new">
              <Plus className="size-4" aria-hidden="true" /> Add product
            </ButtonLink>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="relative flex gap-1 overflow-x-auto rounded-xl bg-card p-1"
          role="tablist"
          aria-label="Status"
        >
          {tabs.map((t) => (
            <button
              key={t.label}
              type="button"
              role="tab"
              aria-selected={status === t.value}
              onClick={() => update({ status: t.value })}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap",
                status === t.value ? "bg-brand text-white" : "text-ink hover:bg-surface",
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
          className="relative sm:w-72"
        >
          <label htmlFor="admin-product-search" className="sr-only">
            Search by name, brand or SKU
          </label>
          <input
            id="admin-product-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, brand or SKU"
            className={cn(inputClass, "pr-10")}
          />
          <Search
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
        </form>
      </div>

      {error && <Alert tone="error">{error.message}</Alert>}
      {setStatus.error && <Alert tone="error">{setStatus.error.message}</Alert>}

      <div
        role="region"
        aria-label="Products (scrolls sideways)"
        tabIndex={0}
        className="relative overflow-x-auto rounded-[var(--radius-card)] border border-line bg-card focus-visible:ring-2 focus-visible:ring-secondary focus-visible:outline-none"
      >
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-line bg-surface text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th scope="col" className="px-4 py-3">
                Product
              </th>
              <th scope="col" className="px-4 py-3">
                Status
              </th>
              <th scope="col" className="px-4 py-3">
                Price
              </th>
              <th scope="col" className="px-4 py-3">
                Stock
              </th>
              <th scope="col" className="px-4 py-3">
                Variants
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {isPending && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-muted">
                  No products found.
                </td>
              </tr>
            )}
            {data?.items.map((p) => (
              <tr key={p.id} className="hover:bg-surface/50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <ProductImage
                      image={p.images[0]}
                      alt={p.name}
                      categorySlug={p.category.slug}
                      sizes="48px"
                      widths={[96]}
                      className="size-12 shrink-0 rounded-lg border border-line"
                    />
                    <div className="min-w-0">
                      <Link
                        to={`/admin/products/${p.id}`}
                        className="font-medium text-ink hover:text-primary"
                      >
                        {p.name}
                      </Link>
                      <p className="text-xs text-muted">
                        {p.brand.name} · {p.category.name} · {PRODUCT_CONDITION_LABELS[p.condition]}
                        {p.featured && " · Featured"}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <StatusPill status={p.status} />
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{formatPrice(p.minPrice)}</td>
                <td className={cn("px-4 py-3", p.totalStock === 0 && "font-semibold text-danger")}>
                  {p.totalStock}
                </td>
                <td className="px-4 py-3">{p.variants.length}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Link
                      to={`/admin/products/${p.id}`}
                      className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-surface"
                      aria-label={`Edit ${p.name}`}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </Link>
                    {p.status === "archived" ? (
                      <button
                        type="button"
                        onClick={() => setStatus.mutate({ id: p.id, action: "restore" })}
                        className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-surface"
                        aria-label={`Restore ${p.name} as draft`}
                      >
                        <RotateCcw className="size-4" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await ask({
                            title: `Archive "${p.name}"?`,
                            message: "It will be hidden from the store. You can restore it later.",
                            confirmLabel: "Archive product",
                            tone: "danger",
                          });
                          if (ok) {
                            setStatus.mutate(
                              { id: p.id, action: "archive" },
                              {
                                onSuccess: () => toast.success(`Archived "${p.name}"`),
                                onError: (err) => toastError(err),
                              },
                            );
                          }
                        }}
                        className="inline-flex size-9 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
                        aria-label={`Archive ${p.name}`}
                      >
                        <Archive className="size-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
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
