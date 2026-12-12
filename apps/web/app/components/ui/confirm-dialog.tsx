import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CircleAlert, HelpCircle, type LucideIcon } from "lucide-react";
import { cn } from "~/lib/cn";
import { Button } from "./button";

export interface ConfirmOptions {
  title: string;
  /** Longer explanation under the title. */
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** "danger" for deletes, refunds and other actions that are hard to undo. */
  tone?: "primary" | "danger";
  icon?: LucideIcon;
}

type Ask = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask | null>(null);

/**
 * Asks the user to confirm an action, in place of window.confirm():
 *
 *   const ask = useConfirm();
 *   if (await ask({ title: "Delete this address?", tone: "danger" })) remove.mutate(id);
 */
export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error("useConfirm must be used inside <ConfirmProvider>");
  return ask;
}

interface Pending extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

/**
 * One shared, branded confirmation dialog on the native <dialog> element, which
 * traps focus, closes on Escape and makes the rest of the page inert.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();

  const ask = useCallback<Ask>(
    (options) =>
      new Promise<boolean>((resolve) => {
        // A second request while one is open cancels the first.
        setPending((current) => {
          current?.resolve(false);
          return { ...options, resolve };
        });
      }),
    [],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!pending || !dialog) return;
    if (!dialog.open) dialog.showModal();
    // Safe choice first: Cancel for destructive actions, otherwise the action itself.
    (pending.tone === "danger" ? cancelRef : confirmRef).current?.focus();
  }, [pending]);

  const settle = useCallback((ok: boolean) => {
    setPending((current) => {
      current?.resolve(ok);
      return null;
    });
    if (dialogRef.current?.open) dialogRef.current.close();
  }, []);

  const danger = pending?.tone === "danger";
  const Icon = pending?.icon ?? (danger ? CircleAlert : HelpCircle);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={pending?.message ? messageId : undefined}
        // Escape fires "cancel"; treat it like the Cancel button.
        onCancel={(e) => {
          e.preventDefault();
          settle(false);
        }}
        // A click on the backdrop lands on the <dialog> itself.
        onClick={(e) => {
          if (e.target === e.currentTarget) settle(false);
        }}
        className={cn(
          "m-auto w-[calc(100%-2rem)] max-w-md rounded-[var(--radius-card)] bg-card p-0 text-ink shadow-2xl",
          "backdrop:bg-black/60 backdrop:backdrop-blur-[2px]",
          "open:animate-[confirm-in_150ms_ease-out]",
        )}
      >
        {pending && (
          <div className="p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <span
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-full",
                  danger ? "bg-danger/10 text-danger" : "bg-surface text-primary",
                )}
              >
                <Icon className="size-6" aria-hidden="true" />
              </span>
              <div className="min-w-0 pt-1">
                <h2 id={titleId} className="text-lg leading-snug font-semibold">
                  {pending.title}
                </h2>
                {pending.message && (
                  <div id={messageId} className="mt-2 text-sm text-muted">
                    {pending.message}
                  </div>
                )}
              </div>
            </div>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button ref={cancelRef} variant="ghost" onClick={() => settle(false)}>
                {pending.cancelLabel ?? "Cancel"}
              </Button>
              <Button
                variant={danger ? "danger" : "primary"}
                ref={confirmRef}
                onClick={() => settle(true)}
              >
                {pending.confirmLabel ?? "Confirm"}
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </ConfirmContext.Provider>
  );
}
