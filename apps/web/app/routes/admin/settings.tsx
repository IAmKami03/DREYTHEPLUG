import { useState, type FormEvent, type ReactNode } from "react";
import { Navigate, useOutletContext } from "react-router";
import { Plus, ShieldAlert, Trash2 } from "lucide-react";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  storeSettingsSchema,
  toMinorUnits,
  type PaymentMethod,
  type StoreSettings,
} from "@dtp/shared";
import { FieldError, Label, PageHeader, Panel, inputClass } from "~/components/admin/ui";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { useSaveStoreSettings, useStoreSettings } from "~/lib/admin-api";
import { cn } from "~/lib/cn";
import { useConfirm } from "~/components/ui/confirm-dialog";
import { toast } from "~/lib/toast";
import { apiErrorToForm, type FieldErrors } from "~/lib/form";
import { site } from "~/lib/site";
import type { AdminContext } from "./layout";

type Bank = StoreSettings["bankAccounts"][number];

function Text({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  className,
  ...rest
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: ReactNode;
  className?: string;
  type?: string;
  inputMode?: "numeric" | "email" | "tel" | "text";
  placeholder?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={inputClass}
        {...rest}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      )}
      <FieldError message={error} />
    </div>
  );
}

function SettingsForm({ initial }: { initial: StoreSettings }) {
  const save = useSaveStoreSettings();
  const ask = useConfirm();
  const [business, setBusiness] = useState(initial.business);
  const [banks, setBanks] = useState<Bank[]>(initial.bankAccounts);
  const [methods, setMethods] = useState<PaymentMethod[]>(initial.paymentMethods);
  const [hours, setHours] = useState(String(initial.transferWindowHours));
  const [threshold, setThreshold] = useState(
    initial.freeDeliveryThreshold === null ? "" : String(initial.freeDeliveryThreshold / 100),
  );
  const [pickup, setPickup] = useState(initial.pickup);
  const [alerts, setAlerts] = useState(initial.orderAlertEmails.join("\n"));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  const bankChanged = JSON.stringify(banks) !== JSON.stringify(initial.bankAccounts);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    const raw = {
      business,
      bankAccounts: banks,
      paymentMethods: methods,
      transferWindowHours: hours.trim() === "" ? undefined : Number(hours),
      freeDeliveryThreshold:
        threshold.trim() === "" ? null : toMinorUnits(Number(threshold.replace(/,/g, ""))),
      pickup,
      orderAlertEmails: alerts
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    };
    const parsed = storeSettingsSchema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
      setErrors(fieldErrors);
      setMessage({ tone: "error", text: "Please check the highlighted fields." });
      return;
    }
    if (
      bankChanged &&
      !(await ask({
        title: "Change the bank details?",
        message:
          "Customers will be told to pay into the new bank details. Every admin will get a security email about this change.",
        confirmLabel: "Save new bank details",
        tone: "danger",
      }))
    ) {
      return;
    }
    setErrors({});
    try {
      await save.mutateAsync(parsed.data);
      setMessage({ tone: "success", text: "Settings saved." });
      toast.success("Settings saved");
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage({ tone: "error", text: msg });
    }
  }

  const setBank = (i: number, change: Partial<Bank>) =>
    setBanks(banks.map((b, j) => (j === i ? { ...b, ...change } : b)));

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {message && <Alert tone={message.tone}>{message.text}</Alert>}

      <Panel title="Bank accounts for transfers">
        <p className="-mt-2 mb-4 flex items-start gap-2 text-sm text-muted">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          Shown to customers on the order page and in emails. Double-check every digit: changes take
          effect immediately and all admins are emailed.
        </p>
        <FieldError message={errors.bankAccounts} />
        <ul className="space-y-4">
          {banks.map((b, i) => (
            <li key={i} className="grid gap-3 rounded-lg bg-surface p-4 sm:grid-cols-3">
              <Text
                id={`bank-${i}-name`}
                label="Bank"
                value={b.bankName}
                onChange={(v) => setBank(i, { bankName: v })}
                error={errors[`bankAccounts.${i}.bankName`]}
              />
              <Text
                id={`bank-${i}-account-name`}
                label="Account name"
                value={b.accountName}
                onChange={(v) => setBank(i, { accountName: v })}
                error={errors[`bankAccounts.${i}.accountName`]}
              />
              <Text
                id={`bank-${i}-number`}
                label="Account number"
                inputMode="numeric"
                value={b.accountNumber}
                onChange={(v) => setBank(i, { accountNumber: v.replace(/\D/g, "").slice(0, 10) })}
                error={errors[`bankAccounts.${i}.accountNumber`]}
              />
              {banks.length > 1 && (
                <div className="sm:col-span-3">
                  <Button
                    variant="danger-ghost"
                    size="sm"
                    onClick={() => setBanks(banks.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-4" aria-hidden="true" /> Remove this account
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {banks.length < 3 && (
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() =>
              setBanks([...banks, { bankName: "", accountName: "", accountNumber: "" }])
            }
          >
            <Plus className="size-4" aria-hidden="true" /> Add another account
          </Button>
        )}
      </Panel>

      <Panel title="Payments">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Payment methods at checkout</legend>
          <div className="space-y-2">
            {PAYMENT_METHODS.map((m) => {
              const unavailable = m === "paystack" && !initial.paystackAvailable;
              return (
                <label key={m} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={methods.includes(m)}
                    onChange={(e) =>
                      setMethods(
                        e.target.checked ? [...methods, m] : methods.filter((x) => x !== m),
                      )
                    }
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <span>
                    {PAYMENT_METHOD_LABELS[m]}
                    {m === "paystack" && initial.paystackAvailable && (
                      <span
                        className={cn(
                          "ml-2 rounded-full px-2 py-0.5 text-xs font-semibold",
                          initial.paystackTestMode
                            ? "bg-warning/10 text-warning"
                            : "bg-success/10 text-success",
                        )}
                      >
                        {initial.paystackTestMode ? "Test mode: no real money" : "Live"}
                      </span>
                    )}
                    {unavailable && (
                      <span className="block text-xs text-muted">
                        Stays hidden from customers until Paystack keys and PAYSTACK_ENABLED are set
                        on the server.
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
          <FieldError message={errors.paymentMethods} />
        </fieldset>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Text
            id="window"
            label="Bank transfer payment window (hours)"
            type="number"
            inputMode="numeric"
            value={hours}
            onChange={setHours}
            error={errors.transferWindowHours}
            hint="Unpaid transfers are cancelled after this, and their items released."
          />
          <Text
            id="free-delivery"
            label={`Free delivery from (${site.currency})`}
            inputMode="numeric"
            placeholder="Leave empty for no free delivery"
            value={threshold}
            onChange={setThreshold}
            error={errors.freeDeliveryThreshold}
            hint="Orders with a subtotal at or above this get free delivery."
          />
        </div>
      </Panel>

      <Panel title="In-store pickup">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={pickup.enabled}
            onChange={(e) => setPickup({ ...pickup, enabled: e.target.checked })}
            className="size-4 accent-primary"
          />
          Offer in-store pickup at checkout
        </label>
        <div className={cn("mt-4 grid gap-4 sm:grid-cols-2", !pickup.enabled && "opacity-60")}>
          <Text
            id="pickup-address"
            label="Pickup address"
            value={pickup.address}
            onChange={(v) => setPickup({ ...pickup, address: v })}
            error={errors["pickup.address"]}
          />
          <Text
            id="pickup-hours"
            label="Opening hours"
            value={pickup.hours}
            onChange={(v) => setPickup({ ...pickup, hours: v })}
            error={errors["pickup.hours"]}
          />
        </div>
      </Panel>

      <Panel title="Order alerts">
        <Label htmlFor="alerts">Email new orders and uploaded transfer proofs to</Label>
        <textarea
          id="alerts"
          rows={3}
          value={alerts}
          onChange={(e) => setAlerts(e.target.value)}
          aria-describedby="alerts-hint"
          className={cn(inputClass, "h-auto py-2")}
        />
        <p id="alerts-hint" className="mt-1 text-xs text-muted">
          One address per line, up to 10.
        </p>
        <FieldError
          message={
            errors.orderAlertEmails ??
            Object.entries(errors).find(([k]) => k.startsWith("orderAlertEmails."))?.[1]
          }
        />
      </Panel>

      <Panel title="Business details">
        <p className="-mt-2 mb-4 text-sm text-muted">
          Used in emails and on PDF receipts. (The storefront footer reads its contact details from
          the web app&apos;s environment settings.)
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Text
            id="business-name"
            label="Business name"
            value={business.name}
            onChange={(v) => setBusiness({ ...business, name: v })}
            error={errors["business.name"]}
          />
          <Text
            id="business-email"
            label="Contact email"
            type="email"
            value={business.email}
            onChange={(v) => setBusiness({ ...business, email: v })}
            error={errors["business.email"]}
          />
          <Text
            id="business-phone"
            label="Phone"
            type="tel"
            value={business.phone}
            onChange={(v) => setBusiness({ ...business, phone: v })}
            error={errors["business.phone"]}
          />
          <Text
            id="business-whatsapp"
            label="WhatsApp number"
            type="tel"
            value={business.whatsapp}
            onChange={(v) => setBusiness({ ...business, whatsapp: v })}
            error={errors["business.whatsapp"]}
            hint="International format, e.g. 2348012345678"
          />
          <Text
            id="business-address"
            label="Address"
            value={business.address}
            onChange={(v) => setBusiness({ ...business, address: v })}
            error={errors["business.address"]}
            className="sm:col-span-2"
          />
        </div>
      </Panel>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" loading={save.isPending}>
          Save settings
        </Button>
        {initial.updatedBy && initial.updatedAt && (
          <p className="text-xs text-muted">
            Last changed by {initial.updatedBy},{" "}
            {new Date(initial.updatedAt).toLocaleString("en-NG", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </p>
        )}
      </div>
    </form>
  );
}

export default function AdminSettings() {
  const { user } = useOutletContext<AdminContext>();
  const { data, isPending, error } = useStoreSettings();
  if (user.role !== "admin") return <Navigate to="/admin" replace />;
  return (
    <>
      <PageHeader title="Settings">Only admins can see and change these.</PageHeader>
      {isPending ? (
        <p className="text-muted">Loading…</p>
      ) : error ? (
        <Alert tone="error">{error.message}</Alert>
      ) : (
        <SettingsForm initial={data} />
      )}
    </>
  );
}
