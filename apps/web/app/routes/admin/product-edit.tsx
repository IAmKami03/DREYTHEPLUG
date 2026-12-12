import { useEffect, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, ExternalLink, Plus, Trash2 } from "lucide-react";
import { PRODUCT_CONDITION_LABELS, PRODUCT_CONDITIONS, PRODUCT_STATUSES } from "@dtp/shared/core";
import { ImageManager } from "~/components/admin/image-manager";
import { FieldError, Label, PageHeader, Panel, inputClass } from "~/components/admin/ui";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { useAdminProduct, useSaveProduct, useTaxonomy } from "~/lib/admin-api";
import { ApiError } from "~/lib/api";
import { cn } from "~/lib/cn";
import {
  emptyProductForm,
  emptyVariant,
  formToInput,
  productToForm,
  validateProductForm,
  type ProductFormValues,
} from "~/lib/product-form";

export default function ProductEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id;
  const product = useAdminProduct(id);
  const categories = useTaxonomy("categories");
  const brands = useTaxonomy("brands");
  const save = useSaveProduct(id);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const form = useForm<ProductFormValues>({ defaultValues: emptyProductForm() });
  const { register, control, handleSubmit, reset, setError, formState } = form;
  const errors = formState.errors as Record<string, { message?: string } | undefined> &
    typeof formState.errors;
  const specs = useFieldArray({ control, name: "specs" });
  const variants = useFieldArray({ control, name: "variants", keyName: "key" });

  // Wait for the brand/category options too: a <select> can't keep a value
  // whose <option> doesn't exist yet, so filling it early silently loses it.
  const optionsReady = Boolean(brands.data && categories.data);
  useEffect(() => {
    if (product.data && optionsReady) reset(productToForm(product.data));
  }, [product.data, optionsReady, reset]);

  /** Nested error message by dotted path, e.g. "variants.0.price". */
  const err = (path: string): string | undefined => {
    const node = path
      .split(".")
      .reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], errors);
    return (node as { message?: string } | undefined)?.message;
  };

  const onSubmit = handleSubmit(async (values) => {
    setMessage(null);
    const clientErrors = validateProductForm(values);
    if (clientErrors) {
      for (const [path, msg] of Object.entries(clientErrors))
        setError(path as never, { message: msg });
      setMessage({ tone: "error", text: "Please fix the highlighted fields." });
      return;
    }
    try {
      const saved = await save.mutateAsync(formToInput(values));
      if (isNew) {
        navigate(`/admin/products/${saved.id}`, { replace: true });
      } else {
        reset(productToForm(saved));
        setMessage({ tone: "success", text: "Saved." });
      }
    } catch (e) {
      if (e instanceof ApiError) {
        for (const [path, msg] of Object.entries(e.fields))
          setError(path as never, { message: msg });
        setMessage({ tone: "error", text: e.message });
      } else {
        setMessage({ tone: "error", text: "Could not save. Check your connection and try again." });
      }
    }
  });

  if ((!isNew && product.isPending) || !optionsReady) return <p className="text-muted">Loading…</p>;
  if (!isNew && product.error) return <Alert tone="error">{product.error.message}</Alert>;

  return (
    <form onSubmit={onSubmit} noValidate>
      <Link
        to="/admin/products"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Products
      </Link>
      <PageHeader
        title={isNew ? "Add product" : (product.data?.name ?? "Edit product")}
        actions={
          <>
            {!isNew && product.data?.status === "active" && (
              <a
                href={`/product/${product.data.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-primary hover:bg-card"
              >
                View in store <ExternalLink className="size-4" aria-hidden="true" />
              </a>
            )}
            <Button type="submit" loading={formState.isSubmitting}>
              {isNew ? "Create product" : "Save changes"}
            </Button>
          </>
        }
      />
      {message && (
        <div className="mb-4">
          <Alert tone={message.tone}>{message.text}</Alert>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <Panel title="Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="name">Name</Label>
                <input
                  id="name"
                  {...register("name")}
                  aria-invalid={Boolean(err("name"))}
                  className={inputClass}
                />
                <FieldError message={err("name")} />
              </div>
              <div>
                <Label htmlFor="brand">Brand</Label>
                <select
                  id="brand"
                  {...register("brand")}
                  aria-invalid={Boolean(err("brand"))}
                  className={inputClass}
                >
                  <option value="">Choose…</option>
                  {brands.data?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <FieldError message={err("brand")} />
                {brands.data?.length === 0 && (
                  <p className="mt-1.5 text-sm text-muted">
                    No brands yet.{" "}
                    <Link to="/admin/brands" className="font-semibold text-primary hover:underline">
                      Add a brand
                    </Link>{" "}
                    first, then come back.
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="category">Category</Label>
                <select
                  id="category"
                  {...register("category")}
                  aria-invalid={Boolean(err("category"))}
                  className={inputClass}
                >
                  <option value="">Choose…</option>
                  {categories.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <FieldError message={err("category")} />
                {categories.data?.length === 0 && (
                  <p className="mt-1.5 text-sm text-muted">
                    No categories yet.{" "}
                    <Link
                      to="/admin/categories"
                      className="font-semibold text-primary hover:underline"
                    >
                      Add a category
                    </Link>{" "}
                    first, then come back.
                  </p>
                )}
              </div>
              <div>
                <Label htmlFor="condition">Condition</Label>
                <select id="condition" {...register("condition")} className={inputClass}>
                  {PRODUCT_CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {PRODUCT_CONDITION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="warranty">Warranty</Label>
                <input
                  id="warranty"
                  {...register("warranty")}
                  placeholder="e.g. 6 months"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="shortDescription">Short description</Label>
                <input
                  id="shortDescription"
                  {...register("shortDescription")}
                  maxLength={300}
                  placeholder="One line shown near the price"
                  className={inputClass}
                />
                <FieldError message={err("shortDescription")} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="description">Description</Label>
                <textarea
                  id="description"
                  {...register("description")}
                  rows={6}
                  className={cn(inputClass, "h-auto py-2")}
                />
              </div>
            </div>
          </Panel>

          <Panel title="Images">
            <Controller
              control={control}
              name="images"
              render={({ field }) => (
                <ImageManager
                  images={field.value}
                  onChange={field.onChange}
                  error={err("images")}
                />
              )}
            />
          </Panel>

          <Panel title="Variants">
            <p className="mb-4 text-sm text-muted">
              Each variant has its own SKU, price and stock. Prices are in naira; leave sale price
              empty when not on sale.
            </p>
            {err("variants") && <FieldError message={err("variants")} />}
            <div className="space-y-4">
              {variants.fields.map((field, i) => (
                <fieldset key={field.key} className="rounded-xl border border-line p-4">
                  <legend className="px-1 text-sm font-semibold">Variant {i + 1}</legend>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {(
                      [
                        ["sku", "SKU"],
                        ["storage", "Storage"],
                        ["ram", "RAM"],
                        ["colour", "Colour"],
                        ["price", "Price (₦)"],
                        ["salePrice", "Sale price (₦)"],
                        ["stock", "Stock"],
                      ] as const
                    ).map(([name, label]) => {
                      const path = `variants.${i}.${name}` as const;
                      return (
                        <div key={name}>
                          <Label htmlFor={path}>{label}</Label>
                          <input
                            id={path}
                            {...register(path)}
                            inputMode={
                              ["price", "salePrice", "stock"].includes(name) ? "decimal" : undefined
                            }
                            aria-invalid={Boolean(err(path))}
                            className={inputClass}
                          />
                          <FieldError message={err(path)} />
                        </div>
                      );
                    })}
                    <div className="flex items-end justify-between gap-2">
                      <label className="flex h-10 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          {...register(`variants.${i}.isActive`)}
                          className="size-4 accent-primary"
                        />
                        Available
                      </label>
                      <button
                        type="button"
                        disabled={variants.fields.length === 1}
                        onClick={() => variants.remove(i)}
                        className="inline-flex size-10 items-center justify-center rounded-lg text-danger hover:bg-danger/10 disabled:opacity-30"
                        aria-label={`Remove variant ${i + 1}`}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </fieldset>
              ))}
            </div>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => variants.append(emptyVariant())}
            >
              <Plus className="size-4" aria-hidden="true" /> Add variant
            </Button>
          </Panel>

          <Panel title="Specifications">
            <p className="mb-4 text-sm text-muted">
              Any name/value pairs, in display order (e.g. Display, Processor, Battery).
            </p>
            <div className="space-y-2">
              {specs.fields.map((field, i) => (
                <div key={field.id} className="grid grid-cols-[1fr_2fr_auto] gap-2">
                  <div>
                    <label htmlFor={`specs.${i}.key`} className="sr-only">
                      Spec {i + 1} name
                    </label>
                    <input
                      id={`specs.${i}.key`}
                      {...register(`specs.${i}.key`)}
                      placeholder="Name"
                      aria-invalid={Boolean(err(`specs.${i}.key`))}
                      className={inputClass}
                    />
                    <FieldError message={err(`specs.${i}.key`)} />
                  </div>
                  <div>
                    <label htmlFor={`specs.${i}.value`} className="sr-only">
                      Spec {i + 1} value
                    </label>
                    <input
                      id={`specs.${i}.value`}
                      {...register(`specs.${i}.value`)}
                      placeholder="Value"
                      aria-invalid={Boolean(err(`specs.${i}.value`))}
                      className={inputClass}
                    />
                    <FieldError message={err(`specs.${i}.value`)} />
                  </div>
                  <button
                    type="button"
                    onClick={() => specs.remove(i)}
                    className="inline-flex size-10 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
                    aria-label={`Remove spec ${i + 1}`}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => specs.append({ key: "", value: "" })}
            >
              <Plus className="size-4" aria-hidden="true" /> Add spec
            </Button>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Publishing">
            <div className="space-y-4">
              <div>
                <Label htmlFor="status">Status</Label>
                <select
                  id="status"
                  {...register("status")}
                  className={cn(inputClass, "capitalize")}
                >
                  {PRODUCT_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-muted">Only active products appear in the store.</p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  {...register("featured")}
                  className="size-4 accent-primary"
                />
                Featured on the home page
              </label>
            </div>
          </Panel>
          <Panel title="Search & URL">
            <div className="space-y-4">
              <div>
                <Label htmlFor="slug">URL slug</Label>
                <input
                  id="slug"
                  {...register("slug")}
                  placeholder="Generated from the name"
                  aria-invalid={Boolean(err("slug"))}
                  className={inputClass}
                />
                <FieldError message={err("slug")} />
                <p className="mt-1 text-xs text-muted">
                  Changing it breaks existing links to this product.
                </p>
              </div>
              <div>
                <Label htmlFor="tags">Tags</Label>
                <input
                  id="tags"
                  {...register("tags")}
                  placeholder="iphone, 5g, flagship"
                  aria-invalid={Boolean(err("tags"))}
                  className={inputClass}
                />
                <FieldError message={err("tags")} />
                <p className="mt-1 text-xs text-muted">
                  Comma-separated. Help customers find this in search.
                </p>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </form>
  );
}
