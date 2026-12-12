import { toast } from "sonner";

export { toast };

/** Toasts the server's message (or a fallback) when a mutation fails. */
export function toastError(error: unknown, fallback = "Something went wrong. Please try again.") {
  toast.error(error instanceof Error && error.message ? error.message : fallback);
}
