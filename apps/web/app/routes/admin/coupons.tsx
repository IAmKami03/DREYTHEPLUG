import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { couponInputSchema, toMinorUnits, type Coupon } from "@dtp/shared";
import { FieldError, Label, PageHeader, Panel, inputClass } from "~/components/admin/ui";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { useConfirm } from "~/components/ui/confirm-dialog";
import { toast, toastError } from "~/lib/toast";
import { couponsApi } from "~/lib/admin-api";
import { ApiError } from "~/lib/api";
import { parseForm, type FieldErrors } from "~/lib/form";
import { formatPrice } from "~/lib/money";

const naira = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[₦,\s]/g, "");
  return s === "" ? undefined : Number.isFinite(Number(s)) ? toMinorUnits(Number(s)) : Number.NaN;
};
const toDateInput = (iso?: string) => (iso ? iso.slice(0, 10) : "");

export function describeCoupon(
  c: Pick<Coupon, "type" | "value" | "maxDiscount" | "minSubtotal">,
): string {
  const off = c.type === "percent" ? `${c.value}% off` : `${formatPrice(c.value)} off`;
  const cap = c.type === "percent" && c.maxDiscount ? ` (max ${formatPrice(c.maxDiscount)})` : "";
  const min = c.minSubtotal ? `, min. spend ${formatPrice(c.minSubtotal)}` : "";
  return `${off}${cap}${min}`;
}

function CouponForm({ coupon, onDone }: { coupon: Coupon | null; onDone: () => void }) {
  const save = couponsApi.useSave();
  const [type, setType] = useState<Coupon["type"]>(coupon?.type ?? "percent");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const rawValue = String(fd.get("value") ?? "").trim();
    const { data, errors: fieldErrors } = parseForm(couponInputSchema, {
      code: fd.get("code"),
      description: fd.get("description") ?? "",
      type,
      value: rawValue === "" ? undefined : type === "percent" ? Number(rawValue) : naira(rawValue),
      minSubtotal: naira(fd.get("minSubtotal")) ?? 0,
      maxDiscount: type === "percent" ? naira(fd.get("maxDiscount")) : undefined,
      startsAt: fd.get("startsAt") || undefined,
      endsAt: fd.get("endsAt") ? `${String(fd.get("endsAt"))}T23:59:59` : undefined,
      usageLimit: fd.get("usageLimit") ? Number(fd.get("usageLimit")) : undefined,
      isActive: fd.get("isActive") === "on",
    });
    if (fieldErrors) return setErrors(fieldErrors);
    try {
      await save.mutateAsync({ ...(coupon ? { id: coupon.id } : {}), input: data });
      onDone();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setMessage(err.message);
      }
    }
  }

  return (
    <Panel title={coupon ? `Edit ${coupon.code}` : "New discount code"} className="mb-6">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {message && <Alert tone="error">{message}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <Label htmlFor="c-code">Code</Label>
            <input
              id="c-code"
              name="code"
              defaultValue={coupon?.code}
              className={`${inputClass} uppercase`}
              aria-invalid={Boolean(errors.code)}
            />
            <FieldError message={errors.code} />
          </div>
          <div>
            <Label htmlFor="c-type">Type</Label>
            <select
              id="c-type"
              value={type}
              onChange={(e) => setType(e.target.value as Coupon["type"])}
              className={inputClass}
            >
              <option value="percent">Percentage off</option>
              <option value="fixed">Fixed amount off</option>
            </select>
          </div>
          <div>
            <Label htmlFor="c-value">{type === "percent" ? "Percent" : "Amount (₦)"}</Label>
            <input
              id="c-value"
              name="value"
              inputMode="decimal"
              defaultValue={
                coupon ? String(coupon.type === "percent" ? coupon.value : coupon.value / 100) : ""
              }
              aria-invalid={Boolean(errors.value)}
              className={inputClass}
            />
            <FieldError message={errors.value} />
          </div>
          <div>
            <Label htmlFor="c-min">Minimum spend (₦)</Label>
            <input
              id="c-min"
              name="minSubtotal"
              inputMode="decimal"
              defaultValue={coupon?.minSubtotal ? String(coupon.minSubtotal / 100) : ""}
              className={inputClass}
            />
          </div>
          {type === "percent" && (
            <div>
              <Label htmlFor="c-max">Maximum discount (₦, optional)</Label>
              <input
                id="c-max"
                name="maxDiscount"
                inputMode="decimal"
                defaultValue={coupon?.maxDiscount ? String(coupon.maxDiscount / 100) : ""}
                className={inputClass}
              />
            </div>
          )}
          <div>
            <Label htmlFor="c-limit">Total uses allowed (optional)</Label>
            <input
              id="c-limit"
              name="usageLimit"
              type="number"
              min={1}
              defaultValue={coupon?.usageLimit ?? ""}
              className={inputClass}
            />
          </div>
          <div>
            <Label htmlFor="c-start">Starts</Label>
            <input
              id="c-start"
              name="startsAt"
              type="date"
              defaultValue={toDateInput(coupon?.startsAt)}
              className={inputClass}
            />
          </div>
          <div>
            <Label htmlFor="c-end">Ends</Label>
            <input
              id="c-end"
              name="endsAt"
              type="date"
              defaultValue={toDateInput(coupon?.endsAt)}
              aria-invalid={Boolean(errors.endsAt)}
              className={inputClass}
            />
            <FieldError message={errors.endsAt} />
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <Label htmlFor="c-desc">Description (shown at checkout)</Label>
            <input
              id="c-desc"
              name="description"
              defaultValue={coupon?.description}
              className={inputClass}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={coupon?.isActive ?? true}
              className="size-4 accent-primary"
            />
            Active
          </label>
        </div>
        <div className="flex gap-2">
          <Button type="submit" loading={save.isPending}>
            {coupon ? "Save" : "Create code"}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}

export default function CouponsPage() {
  const { data, isPending } = couponsApi.useList();
  const remove = couponsApi.useDelete();
  const ask = useConfirm();
  const [editing, setEditing] = useState<Coupon | "new" | null>(null);

  return (
    <>
      <PageHeader
        title="Discount codes"
        actions={
          editing === null && (
            <Button onClick={() => setEditing("new")}>
              <Plus className="size-4" aria-hidden="true" /> Add code
            </Button>
          )
        }
      />
      {editing !== null && (
        <CouponForm
          key={editing === "new" ? "new" : editing.id}
          coupon={editing === "new" ? null : editing}
          onDone={() => setEditing(null)}
        />
      )}
      {remove.error && (
        <div className="mb-4">
          <Alert tone="error">{remove.error.message}</Alert>
        </div>
      )}
      <div
        role="region"
        aria-label="Discount codes (scrolls sideways)"
        tabIndex={0}
        className="relative overflow-x-auto rounded-[var(--radius-card)] border border-line bg-card focus-visible:ring-2 focus-visible:ring-secondary focus-visible:outline-none"
      >
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line bg-surface text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th scope="col" className="px-4 py-3">
                Code
              </th>
              <th scope="col" className="px-4 py-3">
                Discount
              </th>
              <th scope="col" className="px-4 py-3">
                Used
              </th>
              <th scope="col" className="px-4 py-3">
                Valid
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
            {data?.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">
                  No discount codes yet.
                </td>
              </tr>
            )}
            {data?.map((c) => (
              <tr key={c.id} className={c.isActive ? "" : "text-muted"}>
                <td className="px-4 py-3 font-mono font-semibold">{c.code}</td>
                <td className="px-4 py-3">{describeCoupon(c)}</td>
                <td className="px-4 py-3 tabular-nums">
                  {c.usedCount}
                  {c.usageLimit ? ` / ${c.usageLimit}` : ""}
                </td>
                <td className="px-4 py-3 text-xs">
                  {!c.isActive
                    ? "Off"
                    : [
                        c.startsAt && `from ${toDateInput(c.startsAt)}`,
                        c.endsAt && `until ${toDateInput(c.endsAt)}`,
                      ]
                        .filter(Boolean)
                        .join(" ") || "Always"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(c)}
                      className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-surface"
                      aria-label={`Edit ${c.code}`}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await ask({
                          title: `Delete ${c.code}?`,
                          message: "Customers won't be able to use this code any more.",
                          confirmLabel: "Delete code",
                          tone: "danger",
                        });
                        if (ok) {
                          remove.mutate(c.id, {
                            onSuccess: () => toast.success(`Deleted ${c.code}`),
                            onError: (err) => toastError(err),
                          });
                        }
                      }}
                      className="inline-flex size-9 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
                      aria-label={`Delete ${c.code}`}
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
    </>
  );
}
