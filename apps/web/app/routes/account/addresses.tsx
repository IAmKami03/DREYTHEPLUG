import { useState, type FormEvent } from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { MAX_SAVED_ADDRESSES, savedAddressSchema, type SavedAddress } from "@dtp/shared";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { useConfirm } from "~/components/ui/confirm-dialog";
import { toast, toastError } from "~/lib/toast";
import { Field } from "~/components/ui/field";
import { useAddresses, useDeleteAddress, useSaveAddress } from "~/lib/account";
import { cn } from "~/lib/cn";
import { apiErrorToForm, parseForm, type FieldErrors } from "~/lib/form";
import { NIGERIAN_STATES } from "~/lib/ng-states";

function AddressForm({
  address,
  isFirst,
  onDone,
}: {
  address?: SavedAddress;
  isFirst: boolean;
  onDone: () => void;
}) {
  const save = useSaveAddress();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const form = new FormData(e.currentTarget);
    const raw = { ...Object.fromEntries(form), isDefault: form.get("isDefault") === "on" };
    const { data, errors: fieldErrors } = parseForm(savedAddressSchema, raw);
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      await save.mutateAsync({ ...(address ? { id: address.id } : {}), input: data });
      onDone();
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage(msg);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-4 rounded-[var(--radius-card)] border border-line bg-white p-5 sm:grid-cols-2"
    >
      <h2 className="text-lg font-semibold sm:col-span-2">
        {address ? "Edit address" : "Add an address"}
      </h2>
      {message && (
        <div className="sm:col-span-2">
          <Alert tone="error">{message}</Alert>
        </div>
      )}
      <Field
        label="Label (optional)"
        name="label"
        placeholder="Home, Office…"
        defaultValue={address?.label}
        error={errors.label}
        className="sm:col-span-2"
      />
      <Field
        label="Full name"
        name="fullName"
        autoComplete="name"
        defaultValue={address?.fullName}
        error={errors.fullName}
      />
      <Field
        label="Phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={address?.phone}
        error={errors.phone}
      />
      <Field
        label="Street address"
        name="line1"
        autoComplete="address-line1"
        defaultValue={address?.line1}
        error={errors.line1}
        className="sm:col-span-2"
      />
      <Field
        label="Apartment, floor, etc. (optional)"
        name="line2"
        autoComplete="address-line2"
        defaultValue={address?.line2}
        className="sm:col-span-2"
      />
      <Field
        label="City / area"
        name="city"
        autoComplete="address-level2"
        defaultValue={address?.city}
        error={errors.city}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="address-state" className="text-sm font-medium text-ink">
          State
        </label>
        <select
          id="address-state"
          name="state"
          autoComplete="address-level1"
          defaultValue={address?.state ?? ""}
          aria-invalid={errors.state ? true : undefined}
          aria-describedby={errors.state ? "address-state-error" : undefined}
          className={cn(
            "h-11 rounded-xl border bg-white px-3 text-base text-ink",
            errors.state ? "border-danger" : "border-line",
          )}
        >
          <option value="">Choose…</option>
          {NIGERIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        {errors.state && (
          <p id="address-state-error" className="text-sm text-danger" role="alert">
            {errors.state}
          </p>
        )}
      </div>
      <Field
        label="Nearest landmark (optional)"
        name="landmark"
        defaultValue={address?.landmark}
        className="sm:col-span-2"
      />
      {!isFirst && !address?.isDefault && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" name="isDefault" className="size-4 accent-primary" />
          Use as my default address
        </label>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" loading={save.isPending}>
          Save address
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export default function AccountAddresses() {
  const { data: addresses = [], isPending } = useAddresses();
  const remove = useDeleteAddress();
  const ask = useConfirm();
  const save = useSaveAddress();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const full = addresses.length >= MAX_SAVED_ADDRESSES;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Addresses</h1>
          <p className="mt-1 text-sm text-muted">
            Your default address is filled in for you at checkout. Save up to {MAX_SAVED_ADDRESSES}.
          </p>
        </div>
        {editing === null && !full && (
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden="true" /> Add address
          </Button>
        )}
      </div>

      {(remove.error || save.error) && editing === null && (
        <div className="mt-4">
          <Alert tone="error">{(remove.error ?? save.error)!.message}</Alert>
        </div>
      )}

      <div className="mt-6 space-y-4">
        {editing === "new" && (
          <AddressForm isFirst={addresses.length === 0} onDone={() => setEditing(null)} />
        )}
        {isPending ? (
          <p className="text-muted">Loading…</p>
        ) : addresses.length === 0 && editing !== "new" ? (
          <div className="rounded-[var(--radius-card)] bg-surface p-8 text-center">
            <MapPin className="mx-auto size-8 text-secondary" aria-hidden="true" />
            <p className="mt-3 font-medium">No saved addresses</p>
            <p className="mt-1 text-sm text-muted">
              Add one now, or tick &ldquo;Save this address&rdquo; at checkout.
            </p>
          </div>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {addresses.map((a) =>
              editing === a.id ? (
                <li key={a.id} className="md:col-span-2">
                  <AddressForm address={a} isFirst={false} onDone={() => setEditing(null)} />
                </li>
              ) : (
                <li
                  key={a.id}
                  className={cn(
                    "flex flex-col rounded-[var(--radius-card)] border bg-white p-5 text-sm",
                    a.isDefault ? "border-primary" : "border-line",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{a.label || a.fullName}</p>
                    {a.isDefault && (
                      <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-primary">
                        Default
                      </span>
                    )}
                  </div>
                  <address className="mt-2 text-muted not-italic">
                    {a.label && (
                      <>
                        {a.fullName}
                        <br />
                      </>
                    )}
                    {a.line1}
                    {a.line2 && (
                      <>
                        <br />
                        {a.line2}
                      </>
                    )}
                    <br />
                    {a.city}, {a.state}
                    {a.landmark && (
                      <>
                        <br />
                        Near {a.landmark}
                      </>
                    )}
                    <br />
                    {a.phone}
                  </address>
                  <div className="mt-4 flex flex-wrap gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setEditing(a.id)}>
                      <Pencil className="size-4" aria-hidden="true" /> Edit
                      <span className="sr-only"> {a.label || a.line1}</span>
                    </Button>
                    {!a.isDefault && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={save.isPending}
                        onClick={() =>
                          save.mutate({
                            id: a.id,
                            input: {
                              ...a,
                              label: a.label ?? undefined,
                              isDefault: true,
                            },
                          })
                        }
                      >
                        <Star className="size-4" aria-hidden="true" /> Make default
                        <span className="sr-only"> ({a.label || a.line1})</span>
                      </Button>
                    )}
                    <Button
                      variant="danger-ghost"
                      size="sm"
                      disabled={remove.isPending}
                      onClick={async () => {
                        const ok = await ask({
                          title: "Delete this address?",
                          message: [a.label, a.line1].filter(Boolean).join(", "),
                          confirmLabel: "Delete address",
                          tone: "danger",
                        });
                        if (ok) {
                          remove.mutate(a.id, {
                            onSuccess: () => toast.success("Address deleted"),
                            onError: (err) => toastError(err),
                          });
                        }
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden="true" /> Delete
                      <span className="sr-only"> {a.label || a.line1}</span>
                    </Button>
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </>
  );
}
