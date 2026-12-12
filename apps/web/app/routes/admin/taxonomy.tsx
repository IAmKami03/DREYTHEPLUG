import { useState, type FormEvent } from "react";
import { useLocation } from "react-router";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { taxonomyInputSchema, type Category, type ProductImage } from "@dtp/shared";
import { ImageManager } from "~/components/admin/image-manager";
import { FieldError, Label, PageHeader, Panel, inputClass } from "~/components/admin/ui";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import {
  useDeleteTaxonomy,
  useSaveTaxonomy,
  useTaxonomy,
  type TaxonomyKind,
} from "~/lib/admin-api";
import { ApiError } from "~/lib/api";
import { cn } from "~/lib/cn";
import { useConfirm } from "~/components/ui/confirm-dialog";
import { toast, toastError } from "~/lib/toast";
import { parseForm, type FieldErrors } from "~/lib/form";

function TaxonomyForm({
  kind,
  editing,
  onDone,
}: {
  kind: TaxonomyKind;
  editing: Category | null;
  onDone: () => void;
}) {
  const save = useSaveTaxonomy(kind);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [image, setImage] = useState<ProductImage[]>(editing?.image ? [editing.image] : []);
  const singular = kind === "categories" ? "category" : "brand";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const raw = {
      name: fd.get("name"),
      slug: fd.get("slug") || undefined,
      description: fd.get("description") ?? "",
      sortOrder: Number(fd.get("sortOrder") || 0),
      isActive: fd.get("isActive") === "on",
      ...(image[0] ? { image: image[0] } : {}),
    };
    const { data, errors: fieldErrors } = parseForm(taxonomyInputSchema, raw);
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      await save.mutateAsync({ id: editing?.id, input: data });
      onDone();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setMessage(err.message);
      }
    }
  }

  return (
    <Panel title={editing ? `Edit ${editing.name}` : `New ${singular}`}>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {message && <Alert tone="error">{message}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="tax-name">Name</Label>
            <input
              id="tax-name"
              name="name"
              defaultValue={editing?.name}
              aria-invalid={Boolean(errors.name)}
              className={inputClass}
            />
            <FieldError message={errors.name} />
          </div>
          <div>
            <Label htmlFor="tax-slug">URL slug</Label>
            <input
              id="tax-slug"
              name="slug"
              defaultValue={editing?.slug}
              placeholder="Generated from the name"
              aria-invalid={Boolean(errors.slug)}
              className={inputClass}
            />
            <FieldError message={errors.slug} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="tax-description">Description (shown on the {singular} page)</Label>
            <textarea
              id="tax-description"
              name="description"
              rows={3}
              defaultValue={editing?.description}
              className={cn(inputClass, "h-auto py-2")}
            />
          </div>
          <div>
            <Label htmlFor="tax-sort">Sort order</Label>
            <input
              id="tax-sort"
              name="sortOrder"
              type="number"
              min={0}
              defaultValue={editing?.sortOrder ?? 0}
              className={inputClass}
            />
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={editing?.isActive ?? true}
              className="size-4 accent-primary"
            />
            Visible in the store
          </label>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Image (optional)</p>
          <ImageManager images={image} onChange={setImage} folder={kind} max={1} />
        </div>
        <div className="flex gap-2">
          <Button type="submit" loading={save.isPending}>
            {editing ? "Save" : `Create ${singular}`}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}

export default function TaxonomyPage() {
  const location = useLocation();
  const kind: TaxonomyKind = location.pathname.endsWith("/brands") ? "brands" : "categories";
  const title = kind === "brands" ? "Brands" : "Categories";
  const { data, isPending } = useTaxonomy(kind);
  const remove = useDeleteTaxonomy(kind);
  const ask = useConfirm();
  const [editing, setEditing] = useState<Category | null | "new">(null);

  return (
    <>
      <PageHeader
        title={title}
        actions={
          editing === null && (
            <Button onClick={() => setEditing("new")}>
              <Plus className="size-4" aria-hidden="true" /> Add{" "}
              {kind === "brands" ? "brand" : "category"}
            </Button>
          )
        }
      />
      {editing !== null && (
        <div className="mb-6">
          <TaxonomyForm
            key={editing === "new" ? "new" : editing.id}
            kind={kind}
            editing={editing === "new" ? null : editing}
            onDone={() => setEditing(null)}
          />
        </div>
      )}
      {remove.error && (
        <div className="mb-4">
          <Alert tone="error">{remove.error.message}</Alert>
        </div>
      )}
      <div
        role="region"
        aria-label="Categories and brands (scrolls sideways)"
        tabIndex={0}
        className="relative overflow-x-auto rounded-[var(--radius-card)] border border-line bg-card focus-visible:ring-2 focus-visible:ring-secondary focus-visible:outline-none"
      >
        <table className="w-full min-w-[520px] text-sm">
          <thead className="border-b border-line bg-surface text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th scope="col" className="px-4 py-3">
                Name
              </th>
              <th scope="col" className="px-4 py-3">
                Slug
              </th>
              <th scope="col" className="px-4 py-3">
                Products
              </th>
              <th scope="col" className="px-4 py-3">
                Visible
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {isPending && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">
                  Loading…
                </td>
              </tr>
            )}
            {data?.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-3 font-medium">{t.name}</td>
                <td className="px-4 py-3 text-muted">{t.slug}</td>
                <td className="px-4 py-3">{t.productCount ?? 0}</td>
                <td className="px-4 py-3">
                  {t.isActive ? "Yes" : <span className="text-muted">Hidden</span>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(t)}
                      className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-surface"
                      aria-label={`Edit ${t.name}`}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await ask({
                          title: `Delete "${t.name}"?`,
                          message: "This can't be undone.",
                          confirmLabel: "Delete",
                          tone: "danger",
                        });
                        if (ok) {
                          remove.mutate(t.id, {
                            onSuccess: () => toast.success(`Deleted "${t.name}"`),
                            onError: (err) => toastError(err),
                          });
                        }
                      }}
                      className="inline-flex size-9 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
                      aria-label={`Delete ${t.name}`}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing !== null && (
        <button type="button" onClick={() => setEditing(null)} className="sr-only">
          <X aria-hidden="true" /> Close form
        </button>
      )}
    </>
  );
}
