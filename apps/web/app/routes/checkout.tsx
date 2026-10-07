import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, CreditCard, Landmark, LoaderCircle, Lock, Store, Truck } from "lucide-react";
import { SiMastercard, SiVisa } from "react-icons/si";
import {
  PAYMENT_METHOD_LABELS,
  couponCodeSchema,
  placeOrderSchema,
  type DeliveryMethod,
  type PaymentMethod,
  type PlacedOrder,
  MAX_SAVED_ADDRESSES,
  type SavedAddress,
} from "@dtp/shared";
import { ProductImage } from "~/components/catalog/product-image";
import { QuoteIssues } from "~/components/checkout/quote-issues";
import { Totals } from "~/components/checkout/totals";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { Container } from "~/components/ui/container";
import { Field } from "~/components/ui/field";
import { useAddresses } from "~/lib/account";
import { trackBeginCheckout } from "~/lib/analytics";
import { ApiError, api } from "~/lib/api";
import { useMe } from "~/lib/auth";
import { useCheckoutSettings, useQuote } from "~/lib/cart";
import { cn } from "~/lib/cn";
import { parseForm, type FieldErrors } from "~/lib/form";
import { formatPrice } from "~/lib/money";
import { NIGERIAN_STATES } from "~/lib/ng-states";
import { orderHeaders, rememberOrderToken } from "~/lib/order-access";
import { leaveSite } from "~/lib/redirect";
import { seo } from "~/lib/seo";
import { site } from "~/lib/site";
import { toCartItems, useCartStore } from "~/stores/cart";

export const meta = () => seo({ title: "Checkout", noindex: true });

interface AddressFields {
  line1: string;
  line2: string;
  city: string;
  state: string;
  landmark: string;
}

const EMPTY_ADDRESS: AddressFields = { line1: "", line2: "", city: "", state: "", landmark: "" };

const addressFields = (a: SavedAddress): AddressFields => ({
  line1: a.line1,
  line2: a.line2 ?? "",
  city: a.city,
  state: a.state,
  landmark: a.landmark ?? "",
});

function Section({ step, title, children }: { step: number; title: string; children: ReactNode }) {
  return (
    <section
      className="rounded-[var(--radius-card)] border border-line bg-white p-5 sm:p-6"
      aria-labelledby={`step-${step}`}
    >
      <h2 id={`step-${step}`} className="mb-4 flex items-center gap-3 text-base font-semibold">
        <span
          className="flex size-7 items-center justify-center rounded-full bg-primary text-sm text-white"
          aria-hidden="true"
        >
          {step}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Choice({
  name,
  value,
  checked,
  onChange,
  icon,
  title,
  detail,
  extra,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: (v: string) => void;
  icon: ReactNode;
  title: string;
  detail?: string;
  extra?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors",
        checked
          ? "border-primary bg-surface ring-1 ring-primary"
          : "border-line hover:border-secondary",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className="mt-1 size-4 accent-primary"
      />
      <span className="text-secondary" aria-hidden="true">
        {icon}
      </span>
      <span className="flex-1 text-sm">
        <span className="flex justify-between gap-2 font-semibold text-ink">
          {title}
          {extra}
        </span>
        {detail && <span className="mt-0.5 block text-muted">{detail}</span>}
      </span>
    </label>
  );
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: user } = useMe();
  const lines = useCartStore((s) => s.lines);
  const hydrated = useCartStore((s) => s.hydrated);
  const clear = useCartStore((s) => s.clear);
  const settings = useCheckoutSettings();

  // Only what the customer typed; anything untouched falls back to their account.
  const [edits, setEdits] = useState<{ name?: string; email?: string; phone?: string }>({});
  const customer = {
    name: edits.name ?? user?.name ?? "",
    email: edits.email ?? user?.email ?? "",
    phone: edits.phone ?? user?.phone ?? "",
  };
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("delivery");
  const [zoneId, setZoneId] = useState("");
  // Signed-in customers start with their default saved address until they type or pick another.
  const savedAddresses = useAddresses(Boolean(user)).data ?? [];
  const [typedAddress, setAddress] = useState<AddressFields | null>(null);
  const [pickedSavedId, setPickedSavedId] = useState<string | null>(null);
  const defaultSaved = savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
  const address = typedAddress ?? (defaultSaved ? addressFields(defaultSaved) : EMPTY_ADDRESS);
  const savedId = pickedSavedId ?? (typedAddress === null && defaultSaved ? defaultSaved.id : "");
  const [saveChoice, setSaveChoice] = useState<boolean | null>(null);
  const matchesSaved = savedAddresses.some(
    (a) =>
      a.line1.trim().toLowerCase() === address.line1.trim().toLowerCase() &&
      a.city.trim().toLowerCase() === address.city.trim().toLowerCase() &&
      a.state === address.state,
  );
  const canSave = Boolean(user) && !matchesSaved && savedAddresses.length < MAX_SAVED_ADDRESSES;
  const saveAddress = canSave && (saveChoice ?? savedAddresses.length === 0);
  const [notes, setNotes] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | undefined>();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("bank_transfer");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  const items = toCartItems(lines);

  // begin_checkout once per visit to this page (no-op without analytics consent).
  const trackedCheckout = useRef(false);
  useEffect(() => {
    if (!hydrated || lines.length === 0 || trackedCheckout.current) return;
    trackedCheckout.current = true;
    trackBeginCheckout(
      lines.map((l) => ({
        id: l.productId,
        name: l.name,
        variant: l.variantLabel,
        price: l.unitPrice,
        quantity: l.quantity,
      })),
      site.currency,
    );
  }, [hydrated, lines]);
  const quoteQuery = useQuote(items, {
    deliveryMethod,
    ...(deliveryMethod === "delivery" && zoneId ? { deliveryZoneId: zoneId } : {}),
    ...(coupon ? { couponCode: coupon } : {}),
  });
  const quote = quoteQuery.data;
  const couponIssue = quote?.issues.find((i) => i.code === "COUPON");
  const blocking =
    quote?.issues.filter((i) =>
      ["UNAVAILABLE", "OUT_OF_STOCK", "QUANTITY_REDUCED"].includes(i.code),
    ) ?? [];
  const zones = settings.data?.zones ?? [];
  const methods = settings.data?.paymentMethods ?? ["bank_transfer"];

  if (!hydrated || settings.isPending) {
    return (
      <Container className="flex justify-center py-20">
        <LoaderCircle className="size-8 animate-spin text-primary" aria-label="Loading checkout" />
      </Container>
    );
  }

  if (lines.length === 0) {
    return (
      <Container className="max-w-xl py-20 text-center">
        <h1 className="font-display text-2xl">Your cart is empty</h1>
        <p className="mt-2 text-muted">Add something to your cart to check out.</p>
        <Link to="/" className="mt-6 inline-block font-semibold text-primary hover:underline">
          Continue shopping
        </Link>
      </Container>
    );
  }

  function applyCoupon() {
    const parsed = couponCodeSchema.safeParse(couponInput);
    if (!parsed.success) {
      setErrors((e) => ({ ...e, couponCode: "Enter a valid code" }));
      return;
    }
    setErrors(({ couponCode: _c, ...rest }) => rest);
    setCoupon(parsed.data);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    if (!quote) return;
    if (blocking.length) {
      setMessage("Some items in your cart changed. Please review them before placing your order.");
      return;
    }
    const raw = {
      items,
      customer,
      deliveryMethod,
      ...(deliveryMethod === "delivery"
        ? {
            deliveryZoneId: zoneId || undefined,
            address: Object.fromEntries(Object.entries(address).filter(([, v]) => v.trim() !== "")),
            ...(saveAddress ? { saveAddress: true } : {}),
          }
        : {}),
      ...(coupon && !couponIssue ? { couponCode: coupon } : {}),
      paymentMethod,
      ...(notes.trim() ? { notes } : {}),
      expectedTotal: quote.total,
    };
    const { data, errors: fieldErrors } = parseForm(placeOrderSchema, raw);
    if (fieldErrors) {
      setErrors(fieldErrors);
      setMessage("Please check the highlighted fields.");
      document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
      return;
    }
    setErrors({});
    setPlacing(true);
    let leaving = false;
    try {
      const placed = await api<PlacedOrder>("/orders", { method: "POST", body: data });
      clear();
      qc.removeQueries({ queryKey: ["quote"] });
      if (data.paymentMethod === "paystack") {
        // Straight on to Paystack. If that can't start, the order page has a "Pay now" button.
        rememberOrderToken(placed.order.reference, placed.accessToken);
        try {
          const { authorizationUrl } = await api<{ authorizationUrl: string }>(
            `/orders/${placed.order.reference}/paystack`,
            { method: "POST", headers: orderHeaders(placed.accessToken) },
          );
          leaving = true; // keep the button busy while the browser goes to Paystack
          leaveSite(authorizationUrl);
          return;
        } catch {
          // fall through to the order page
        }
      }
      navigate(
        `/order/${placed.order.reference}?token=${encodeURIComponent(placed.accessToken)}&placed=1`,
        {
          replace: true,
        },
      );
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.code === "CART_CHANGED" || err.code === "PRICE_CHANGED" || err.status === 409)
      ) {
        await quoteQuery.refetch();
        setMessage(`${err.message} Your summary has been updated; please check it and try again.`);
      } else if (err instanceof ApiError) {
        setErrors(err.fields);
        setMessage(err.message);
      } else {
        setMessage("We couldn't reach the store. Check your connection and try again.");
      }
    } finally {
      if (!leaving) setPlacing(false);
    }
  }

  const fieldError = (path: string) => errors[path];
  function editAddress(change: Partial<AddressFields>) {
    setAddress({ ...address, ...change });
    setPickedSavedId("");
  }

  return (
    <Container className="py-8">
      <h1 className="font-display text-2xl sm:text-3xl">Checkout</h1>
      {!user && (
        <p className="mt-2 text-sm text-muted">
          Checking out as a guest.{" "}
          <Link
            to="/sign-in?redirect=/checkout"
            className="font-semibold text-primary hover:underline"
          >
            Sign in
          </Link>{" "}
          to save this order to your account.
        </p>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-6 grid gap-8 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          {message && <Alert tone="error">{message}</Alert>}

          <Section step={1} title="Your details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Full name"
                name="name"
                autoComplete="name"
                value={customer.name}
                onChange={(e) => setEdits({ ...edits, name: e.target.value })}
                error={fieldError("customer.name")}
                className="sm:col-span-2"
              />
              <Field
                label="Email"
                name="email"
                type="email"
                autoComplete="email"
                value={customer.email}
                onChange={(e) => setEdits({ ...edits, email: e.target.value })}
                error={fieldError("customer.email")}
                hint="We'll send your order details here"
              />
              <Field
                label="Phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                value={customer.phone}
                onChange={(e) => setEdits({ ...edits, phone: e.target.value })}
                error={fieldError("customer.phone")}
                hint="For delivery updates"
              />
            </div>
          </Section>

          <Section step={2} title="Delivery">
            <div
              className="grid gap-3 sm:grid-cols-2"
              role="radiogroup"
              aria-label="Delivery method"
            >
              <Choice
                name="deliveryMethod"
                value="delivery"
                checked={deliveryMethod === "delivery"}
                onChange={() => setDeliveryMethod("delivery")}
                icon={<Truck className="size-5" />}
                title="Deliver to me"
                detail="Nationwide delivery"
              />
              {settings.data?.pickup.enabled && (
                <Choice
                  name="deliveryMethod"
                  value="pickup"
                  checked={deliveryMethod === "pickup"}
                  onChange={() => setDeliveryMethod("pickup")}
                  icon={<Store className="size-5" />}
                  title="Pick up in store"
                  detail={settings.data.pickup.address}
                  extra={<span className="text-success">Free</span>}
                />
              )}
            </div>

            {deliveryMethod === "delivery" ? (
              <div className="mt-5 space-y-4">
                <fieldset>
                  <legend className="mb-2 text-sm font-medium">Delivery area</legend>
                  <div className="grid gap-2" role="radiogroup" aria-label="Delivery area">
                    {zones.map((z) => (
                      <Choice
                        key={z.id}
                        name="deliveryZone"
                        value={z.id}
                        checked={zoneId === z.id}
                        onChange={setZoneId}
                        icon={<Building2 className="size-5" />}
                        title={z.name}
                        detail={[z.description, z.eta].filter(Boolean).join(" · ")}
                        extra={<span className="tabular-nums">{formatPrice(z.fee)}</span>}
                      />
                    ))}
                  </div>
                  {fieldError("deliveryZoneId") && (
                    <p className="mt-1 text-sm text-danger" role="alert">
                      {fieldError("deliveryZoneId")}
                    </p>
                  )}
                </fieldset>
                {savedAddresses.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="saved-address" className="text-sm font-medium text-ink">
                      Saved addresses
                    </label>
                    <select
                      id="saved-address"
                      value={savedId}
                      onChange={(e) => {
                        const picked = savedAddresses.find((a) => a.id === e.target.value);
                        setPickedSavedId(e.target.value);
                        setAddress(picked ? addressFields(picked) : EMPTY_ADDRESS);
                      }}
                      className="h-11 rounded-xl border border-line bg-white px-3 text-base text-ink"
                    >
                      {savedAddresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {[a.label, `${a.line1}, ${a.city}`].filter(Boolean).join(" · ")}
                        </option>
                      ))}
                      <option value="">Use a new address</option>
                    </select>
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Street address"
                    name="line1"
                    autoComplete="address-line1"
                    value={address.line1}
                    onChange={(e) => editAddress({ line1: e.target.value })}
                    error={fieldError("address.line1")}
                    className="sm:col-span-2"
                  />
                  <Field
                    label="Apartment, floor, etc. (optional)"
                    name="line2"
                    autoComplete="address-line2"
                    value={address.line2}
                    onChange={(e) => editAddress({ line2: e.target.value })}
                    className="sm:col-span-2"
                  />
                  <Field
                    label="City / area"
                    name="city"
                    autoComplete="address-level2"
                    value={address.city}
                    onChange={(e) => editAddress({ city: e.target.value })}
                    error={fieldError("address.city")}
                  />
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="state" className="text-sm font-medium text-ink">
                      State
                    </label>
                    <select
                      id="state"
                      name="state"
                      autoComplete="address-level1"
                      value={address.state}
                      onChange={(e) => editAddress({ state: e.target.value })}
                      aria-invalid={fieldError("address.state") ? true : undefined}
                      className={cn(
                        "h-11 rounded-xl border bg-white px-3 text-base text-ink",
                        fieldError("address.state") ? "border-danger" : "border-line",
                      )}
                    >
                      <option value="">Choose…</option>
                      {NIGERIAN_STATES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    {fieldError("address.state") && (
                      <p className="text-sm text-danger" role="alert">
                        {fieldError("address.state")}
                      </p>
                    )}
                  </div>
                  <Field
                    label="Nearest landmark (optional)"
                    name="landmark"
                    value={address.landmark}
                    onChange={(e) => editAddress({ landmark: e.target.value })}
                    className="sm:col-span-2"
                  />
                </div>
                {canSave && (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={saveAddress}
                      onChange={(e) => setSaveChoice(e.target.checked)}
                      className="size-4 accent-primary"
                    />
                    Save this address to my account
                  </label>
                )}
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-surface p-4 text-sm">
                <strong className="block">{settings.data?.pickup.address}</strong>
                {settings.data?.pickup.hours}. We&apos;ll message you when your order is ready.
              </p>
            )}
            <label className="mt-5 block text-sm font-medium">
              Order notes (optional)
              <textarea
                name="notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-line px-3.5 py-2 text-base"
              />
            </label>
          </Section>

          <Section step={3} title="Payment">
            <div className="grid gap-3" role="radiogroup" aria-label="Payment method">
              {methods.map((m) => (
                <Choice
                  key={m}
                  name="paymentMethod"
                  value={m}
                  checked={paymentMethod === m}
                  onChange={(v) => setPaymentMethod(v as PaymentMethod)}
                  icon={
                    m === "bank_transfer" ? (
                      <Landmark className="size-5" />
                    ) : (
                      <CreditCard className="size-5" />
                    )
                  }
                  title={PAYMENT_METHOD_LABELS[m]}
                  detail={
                    m === "bank_transfer"
                      ? `We'll show our bank details after you place your order. Pay within ${settings.data?.transferWindowHours ?? 24} hours to keep your items reserved.`
                      : "You'll be taken to Paystack's secure page to pay by card (Verve, Visa, Mastercard), bank transfer or USSD. Your card details never reach us."
                  }
                  extra={
                    m === "paystack" ? (
                      <span className="flex items-center gap-1.5 text-muted">
                        <SiVisa className="size-6" aria-label="Visa" role="img" />
                        <SiMastercard className="size-5" aria-label="Mastercard" role="img" />
                      </span>
                    ) : undefined
                  }
                />
              ))}
            </div>
          </Section>
        </div>

        <aside
          aria-label="Order summary"
          className="h-fit space-y-5 rounded-[var(--radius-card)] border border-line bg-white p-5 lg:sticky lg:top-40"
        >
          <h2 className="text-base font-semibold">Order summary</h2>
          <ul className="space-y-3">
            {lines.map((l) => {
              const q = quote?.lines.find((x) => x.variantId === l.variantId);
              return (
                <li key={l.variantId} className="flex gap-3 text-sm">
                  <span className="relative shrink-0">
                    <ProductImage
                      image={l.image}
                      alt={l.name}
                      sizes="56px"
                      widths={[112]}
                      className="size-14 rounded-lg border border-line"
                    />
                    <span className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
                      {q?.quantity ?? l.quantity}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{l.name}</span>
                    {l.variantLabel && (
                      <span className="block text-xs text-muted">{l.variantLabel}</span>
                    )}
                  </span>
                  <span className="font-medium tabular-nums">
                    {q ? formatPrice(q.lineTotal) : "…"}
                  </span>
                </li>
              );
            })}
          </ul>

          {quote && <QuoteIssues issues={quote.issues} ignore={["COUPON", "ZONE"]} />}

          <div>
            <label htmlFor="coupon" className="text-sm font-medium">
              Discount code
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="coupon"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyCoupon();
                  }
                }}
                autoComplete="off"
                aria-invalid={errors.couponCode || couponIssue ? true : undefined}
                aria-describedby="coupon-status"
                className="h-11 min-w-0 flex-1 rounded-xl border border-line px-3 text-base uppercase"
              />
              <Button variant="outline" onClick={applyCoupon}>
                Apply
              </Button>
            </div>
            <p id="coupon-status" className="mt-1 text-sm" role="status">
              {errors.couponCode ? (
                <span className="text-danger">{errors.couponCode}</span>
              ) : couponIssue && coupon ? (
                <span className="text-danger">{couponIssue.message}</span>
              ) : quote?.coupon ? (
                <span className="text-success">
                  {quote.coupon.code} applied
                  {quote.coupon.description ? `: ${quote.coupon.description}` : ""}.{" "}
                  <button
                    type="button"
                    className="font-semibold text-primary underline"
                    onClick={() => {
                      setCoupon(undefined);
                      setCouponInput("");
                    }}
                  >
                    Remove
                  </button>
                </span>
              ) : null}
            </p>
          </div>

          {quote ? (
            <Totals
              subtotal={quote.subtotal}
              discount={quote.discount}
              couponCode={quote.coupon?.code}
              deliveryFee={deliveryMethod === "pickup" || zoneId ? quote.deliveryFee : undefined}
              deliveryLabel={deliveryMethod === "pickup" ? "In-store pickup" : "Delivery"}
              freeDeliveryRemaining={quote.freeDeliveryRemaining}
              total={quote.total}
            />
          ) : (
            <p className="text-sm text-muted">Calculating…</p>
          )}

          <Button
            type="submit"
            variant="gradient"
            size="lg"
            className="w-full"
            loading={placing}
            disabled={!quote || quoteQuery.isFetching || blocking.length > 0}
          >
            <Lock className="size-4" aria-hidden="true" />
            {paymentMethod === "paystack" ? "Continue to payment" : "Place order"}
            {quote ? ` · ${formatPrice(quote.total)}` : ""}
          </Button>
          <p className="text-center text-xs text-muted">
            By placing your order you agree to our{" "}
            <Link to="/policies/terms" className="underline">
              terms
            </Link>{" "}
            and{" "}
            <Link to="/policies/returns" className="underline">
              returns policy
            </Link>
            .
          </p>
        </aside>
      </form>
    </Container>
  );
}
