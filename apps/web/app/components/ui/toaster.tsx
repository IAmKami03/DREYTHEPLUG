import { Toaster as Sonner } from "sonner";
import { CircleAlert, CircleCheck, Info, LoaderCircle, TriangleAlert } from "lucide-react";

/**
 * Brand-styled toasts (sonner). Show one with `toast.success("Saved")` from
 * "~/lib/toast". Bottom-centre on phones, clear of the WhatsApp button.
 */
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      offset={{ bottom: 96 }}
      mobileOffset={{ bottom: 96 }}
      duration={4500}
      closeButton
      icons={{
        success: <CircleCheck className="size-5 text-success" aria-hidden="true" />,
        error: <CircleAlert className="size-5 text-danger" aria-hidden="true" />,
        warning: <TriangleAlert className="size-5 text-warning" aria-hidden="true" />,
        info: <Info className="size-5 text-primary" aria-hidden="true" />,
        loading: <LoaderCircle className="size-5 animate-spin text-primary" aria-hidden="true" />,
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "group flex w-full items-start gap-3 rounded-xl border border-line bg-white p-4 pr-10 text-sm text-ink shadow-lg",
          title: "font-semibold",
          description: "mt-0.5 text-muted",
          icon: "mt-0.5 shrink-0",
          success: "border-l-4 border-l-success",
          error: "border-l-4 border-l-danger",
          warning: "border-l-4 border-l-warning",
          info: "border-l-4 border-l-primary",
          closeButton:
            "absolute top-3 right-3 inline-flex size-6 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-ink",
          actionButton:
            "ml-auto shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover",
        },
      }}
    />
  );
}
