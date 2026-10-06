import { Link } from "react-router";
import { FolderTree, Package, Plus, Tags, Upload } from "lucide-react";
import { PageHeader, Panel } from "~/components/admin/ui";
import { ButtonLink } from "~/components/ui/button";
import { useAdminProducts, useTaxonomy } from "~/lib/admin-api";

function Stat({ label, value, href }: { label: string; value: number | undefined; href: string }) {
  return (
    <Link
      to={href}
      className="rounded-[var(--radius-card)] border border-line bg-white p-5 hover:border-secondary"
    >
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold text-ink">{value ?? "–"}</p>
    </Link>
  );
}

/** Overview. Sales figures and recent orders arrive with orders in Phases 3–4. */
export default function AdminDashboard() {
  const active = useAdminProducts({ status: "active" });
  const drafts = useAdminProducts({ status: "draft" });
  const categories = useTaxonomy("categories");
  const brands = useTaxonomy("brands");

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
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Live products"
          value={active.data?.total}
          href="/admin/products?status=active"
        />
        <Stat label="Drafts" value={drafts.data?.total} href="/admin/products?status=draft" />
        <Stat label="Categories" value={categories.data?.length} href="/admin/categories" />
        <Stat label="Brands" value={brands.data?.length} href="/admin/brands" />
      </div>
      <Panel title="Quick links" className="mt-6">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { to: "/admin/products", label: "Manage products", Icon: Package },
            { to: "/admin/products/import", label: "Import from CSV", Icon: Upload },
            { to: "/admin/categories", label: "Categories", Icon: FolderTree },
            { to: "/admin/brands", label: "Brands", Icon: Tags },
          ].map(({ to, label, Icon }) => (
            <li key={to}>
              <Link
                to={to}
                className="flex items-center gap-3 rounded-lg bg-surface p-3 text-sm font-medium hover:text-primary"
              >
                <Icon className="size-5 text-secondary" aria-hidden="true" /> {label}
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
