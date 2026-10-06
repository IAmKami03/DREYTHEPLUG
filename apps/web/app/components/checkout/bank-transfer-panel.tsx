import { useEffect, useRef, useState } from "react";
import { Check, Clock, Copy, FileUp, MessageCircle } from "lucide-react";
import type { BankAccount, Order } from "@dtp/shared";
import { ApiError } from "~/lib/api";
import { formatPrice } from "~/lib/money";
import { site, whatsappLink } from "~/lib/site";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        });
      }}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-white"
      aria-label={`Copy ${label}`}
    >
      {copied ? (
        <Check className="size-3.5" aria-hidden="true" />
      ) : (
        <Copy className="size-3.5" aria-hidden="true" />
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function Row({
  label,
  value,
  copy,
  strong,
}: {
  label: string;
  value: string;
  copy?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="flex items-center gap-1 text-right">
        <span
          className={strong ? "text-lg font-bold tracking-wide text-ink" : "font-semibold text-ink"}
        >
          {value}
        </span>
        {copy && <CopyButton value={copy} label={label} />}
      </dd>
    </div>
  );
}

/** "11h 42m left" — re-renders every 30 s. */
function useTimeLeft(expiresAt: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [expiresAt]);
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0) return "Payment window has passed";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h > 0 ? `${h}h ` : ""}${m}m left to pay`;
}

interface Props {
  order: Order;
  bankAccounts: BankAccount[];
  onUpload: (file: File) => Promise<void>;
}

export function BankTransferPanel({ order, bankAccounts, onUpload }: Props) {
  const timeLeft = useTimeLeft(order.expiresAt);
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const proofReceived = order.paymentStatus === "proof_uploaded";
  const deadline = order.expiresAt
    ? new Date(order.expiresAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
    : null;

  async function onFile(file: File | undefined) {
    setProblem(null);
    if (!file) return;
    if (!ACCEPT.includes(file.type) || file.size > MAX_BYTES) {
      setProblem("Upload a JPG, PNG, WebP or PDF under 5 MB.");
      return;
    }
    setUploading(true);
    try {
      await onUpload(file);
    } catch (err) {
      setProblem(
        err instanceof ApiError
          ? err.message
          : "Upload failed. Please try again or send it on WhatsApp.",
      );
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  const waMessage = `Hi Dreytheplug, I've paid ${formatPrice(order.total)} for order ${order.reference}. Here is my transfer receipt.`;

  return (
    <section
      aria-labelledby="pay-title"
      className="rounded-[var(--radius-card)] border-2 border-primary bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="pay-title" className="font-display text-xl">
            {proofReceived ? "We've received your proof" : "Complete your payment"}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {proofReceived
              ? "Thanks! We'll confirm your payment shortly and email your receipt. You can upload a different file if needed."
              : `Transfer the exact amount below and use your order reference as the payment description${deadline ? `, before ${deadline}` : ""}.`}
          </p>
        </div>
        {timeLeft && !proofReceived && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-3 py-1 text-xs font-semibold text-warning">
            <Clock className="size-3.5" aria-hidden="true" /> {timeLeft}
          </p>
        )}
      </div>

      <div className="mt-5 space-y-4">
        {bankAccounts.map((a) => (
          <dl key={a.accountNumber} className="divide-y divide-line rounded-xl bg-surface px-4">
            <Row label="Bank" value={a.bankName} />
            <Row label="Account name" value={a.accountName} />
            <Row label="Account number" value={a.accountNumber} copy={a.accountNumber} strong />
          </dl>
        ))}
        <dl className="divide-y divide-line rounded-xl border border-line px-4">
          <Row
            label="Amount"
            value={formatPrice(order.total)}
            copy={String(order.total / 100)}
            strong
          />
          <Row label="Reference" value={order.reference} copy={order.reference} strong />
        </dl>
      </div>

      <div className="mt-6 space-y-3">
        {problem && <Alert tone="error">{problem}</Alert>}
        <input
          ref={input}
          id="proof"
          type="file"
          accept={ACCEPT.join(",")}
          className="sr-only"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            size="lg"
            className="flex-1"
            onClick={() => input.current?.click()}
            loading={uploading}
          >
            <FileUp className="size-5" aria-hidden="true" />
            {proofReceived ? "Upload another file" : "Upload proof of payment"}
          </Button>
          <a
            href={whatsappLink(site.whatsappNumber, waMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-primary px-6 font-semibold text-primary hover:bg-surface"
          >
            <MessageCircle className="size-5" aria-hidden="true" /> Send on WhatsApp
          </a>
        </div>
        <p className="text-xs text-muted">Screenshot or PDF of your bank receipt, up to 5 MB.</p>
      </div>
    </section>
  );
}
