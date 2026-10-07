import { Circle, CircleCheck, CircleDot, CircleX } from "lucide-react";
import type { Order, TrackedOrder } from "@dtp/shared";
import { cn } from "~/lib/cn";
import { orderProgress } from "~/lib/order-progress";

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });

/** Step-by-step order status: vertical on phones, horizontal from sm up. */
export function OrderProgress({
  order,
  className,
}: {
  order: Order | TrackedOrder;
  className?: string;
}) {
  const { steps, stopped } = orderProgress(order);
  return (
    <section
      aria-labelledby="order-progress"
      className={cn("rounded-[var(--radius-card)] border border-line bg-white p-5", className)}
    >
      <h2 id="order-progress" className="sr-only">
        Order progress
      </h2>
      {stopped && (
        <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-danger">
          <CircleX className="size-5" aria-hidden="true" /> {stopped}
        </p>
      )}
      <ol className="grid gap-4 sm:grid-cols-4 sm:gap-3">
        {steps.map((s, i) => {
          const Icon =
            s.state === "done" ? CircleCheck : s.state === "current" ? CircleDot : Circle;
          return (
            <li
              key={s.key}
              aria-current={s.state === "current" ? "step" : undefined}
              className="relative flex gap-3 sm:flex-col sm:gap-2"
            >
              {i < steps.length - 1 && (
                // Connector to the next step.
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute top-7 left-[0.6875rem] h-[calc(100%-0.75rem)] w-0.5 sm:top-[0.6875rem] sm:left-8 sm:h-0.5 sm:w-[calc(100%-1.25rem)]",
                    s.state === "done" && steps[i + 1]?.state === "done" ? "bg-success" : "bg-line",
                  )}
                />
              )}
              <Icon
                aria-hidden="true"
                className={cn(
                  "relative size-6 shrink-0 bg-white",
                  s.state === "done"
                    ? "text-success"
                    : s.state === "current"
                      ? "text-primary"
                      : "text-muted",
                )}
              />
              <div className="min-w-0">
                <p
                  className={cn(
                    "text-sm font-semibold",
                    s.state === "upcoming" ? "text-muted" : "text-ink",
                  )}
                >
                  {s.label}
                  <span className="sr-only">
                    {s.state === "done" ? " (done)" : s.state === "current" ? " (in progress)" : ""}
                  </span>
                </p>
                {s.at && <p className="text-xs text-muted">{when(s.at)}</p>}
                {s.hint && <p className="text-xs text-primary">{s.hint}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
