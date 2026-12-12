import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { deliveryZoneInputSchema, toMinorUnits, type DeliveryZone } from "@dtp/shared";
import { FieldError, Label, PageHeader, Panel, inputClass } from "~/components/admin/ui";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { useConfirm } from "~/components/ui/confirm-dialog";
import { toast, toastError } from "~/lib/toast";
import { deliveryZonesApi } from "~/lib/admin-api";
import { ApiError } from "~/lib/api";
import { parseForm, type FieldErrors } from "~/lib/form";
import { formatPrice } from "~/lib/money";

function ZoneForm({ zone, onDone }: { zone: DeliveryZone | null; onDone: () => void }) {
  const save = deliveryZonesApi.useSave();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const fee = Number(String(fd.get("fee") ?? "").replace(/[₦,\s]/g, ""));
    const { data, errors: fieldErrors } = parseForm(deliveryZoneInputSchema, {
      name: fd.get("name"),
      description: fd.get("description") ?? "",
      fee:
        Number.isFinite(fee) && String(fd.get("fee")).trim() !== "" ? toMinorUnits(fee) : undefined,
      eta: fd.get("eta") ?? "",
      sortOrder: Number(fd.get("sortOrder") || 0),
      isActive: fd.get("isActive") === "on",
    });
    if (fieldErrors) return setErrors(fieldErrors);
    try {
      await save.mutateAsync({ ...(zone ? { id: zone.id } : {}), input: data });
      onDone();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setMessage(err.message);
      }
    }
  }

  return (
    <Panel title={zone ? `Edit ${zone.name}` : "New delivery zone"} className="mb-6">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {message && <Alert tone="error">{message}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="z-name">Name</Label>
            <input
              id="z-name"
              name="name"
              defaultValue={zone?.name}
              aria-invalid={Boolean(errors.name)}
              className={inputClass}
            />
            <FieldError message={errors.name} />
          </div>
          <div>
            <Label htmlFor="z-fee">Fee (₦)</Label>
            <input
              id="z-fee"
              name="fee"
              inputMode="decimal"
              defaultValue={zone ? String(zone.fee / 100) : ""}
              aria-invalid={Boolean(errors.fee)}
              className={inputClass}
            />
            <FieldError message={errors.fee} />
          </div>
          <div>
            <Label htmlFor="z-eta">Delivery time</Label>
            <input
              id="z-eta"
              name="eta"
              defaultValue={zone?.eta}
              placeholder="e.g. 1–2 working days"
              className={inputClass}
            />
          </div>
          <div>
            <Label htmlFor="z-sort">Sort order</Label>
            <input
              id="z-sort"
              name="sortOrder"
              type="number"
              min={0}
              defaultValue={zone?.sortOrder ?? 0}
              className={inputClass}
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="z-desc">Areas covered (shown to customers)</Label>
            <input
              id="z-desc"
              name="description"
              defaultValue={zone?.description}
              className={inputClass}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={zone?.isActive ?? true}
              className="size-4 accent-primary"
            />
            Available at checkout
          </label>
        </div>
        <div className="flex gap-2">
          <Button type="submit" loading={save.isPending}>
            {zone ? "Save" : "Create zone"}
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Panel>
  );
}

export default function DeliveryZonesPage() {
  const { data, isPending } = deliveryZonesApi.useList();
  const remove = deliveryZonesApi.useDelete();
  const ask = useConfirm();
  const [editing, setEditing] = useState<DeliveryZone | "new" | null>(null);

  return (
    <>
      <PageHeader
        title="Delivery zones"
        actions={
          editing === null && (
            <Button onClick={() => setEditing("new")}>
              <Plus className="size-4" aria-hidden="true" /> Add zone
            </Button>
          )
        }
      >
        Customers choose a zone at checkout. Orders above the free-delivery threshold (in Settings)
        ship free.
      </PageHeader>
      {editing !== null && (
        <ZoneForm
          key={editing === "new" ? "new" : editing.id}
          zone={editing === "new" ? null : editing}
          onDone={() => setEditing(null)}
        />
      )}
      {remove.error && <Alert tone="error">{remove.error.message}</Alert>}
      <div
        role="region"
        aria-label="Delivery zones (scrolls sideways)"
        tabIndex={0}
        className="relative overflow-x-auto rounded-[var(--radius-card)] border border-line bg-card focus-visible:ring-2 focus-visible:ring-secondary focus-visible:outline-none"
      >
        <table className="w-full min-w-[560px] text-sm">
          <thead className="border-b border-line bg-surface text-left text-xs tracking-wide text-muted uppercase">
            <tr>
              <th scope="col" className="px-4 py-3">
                Zone
              </th>
              <th scope="col" className="px-4 py-3">
                Fee
              </th>
              <th scope="col" className="px-4 py-3">
                Delivery time
              </th>
              <th scope="col" className="px-4 py-3">
                Active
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
            {data?.map((z) => (
              <tr key={z.id}>
                <td className="px-4 py-3">
                  <p className="font-medium">{z.name}</p>
                  {z.description && <p className="text-xs text-muted">{z.description}</p>}
                </td>
                <td className="px-4 py-3 tabular-nums">{formatPrice(z.fee)}</td>
                <td className="px-4 py-3">{z.eta}</td>
                <td className="px-4 py-3">
                  {z.isActive ? "Yes" : <span className="text-muted">No</span>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setEditing(z)}
                      className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-surface"
                      aria-label={`Edit ${z.name}`}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await ask({
                          title: `Delete the "${z.name}" zone?`,
                          message: "Customers in this area won't be able to choose it at checkout.",
                          confirmLabel: "Delete zone",
                          tone: "danger",
                        });
                        if (ok) {
                          remove.mutate(z.id, {
                            onSuccess: () => toast.success(`Deleted the "${z.name}" zone`),
                            onError: (err) => toastError(err),
                          });
                        }
                      }}
                      className="inline-flex size-9 items-center justify-center rounded-lg text-danger hover:bg-danger/10"
                      aria-label={`Delete ${z.name}`}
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
