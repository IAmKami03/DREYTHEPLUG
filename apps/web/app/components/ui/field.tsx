import { useId, type InputHTMLAttributes, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "~/lib/cn";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  /** Decorative icon shown inside the input, on the left. */
  icon?: LucideIcon;
  /** Control placed inside the input, on the right (e.g. a show-password button). */
  trailing?: ReactNode;
  /** Extra content under the input, linked to it with aria-describedby. */
  description?: ReactNode;
}

/** Labelled input with accessible hint and error text. */
export function Field({
  label,
  name,
  error,
  hint,
  icon: Icon,
  trailing,
  description,
  className,
  ...props
}: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const descriptionId = description ? `${id}-description` : undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon
            className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
        )}
        <input
          id={id}
          name={name}
          aria-invalid={error ? true : undefined}
          aria-describedby={[hintId, descriptionId, errorId].filter(Boolean).join(" ") || undefined}
          className={cn(
            "h-11 w-full rounded-xl border bg-white px-3.5 text-base text-ink transition-colors outline-none",
            "placeholder:text-muted/70 focus:border-secondary focus:ring-2 focus:ring-secondary/30",
            Icon && "pl-11",
            trailing != null && "pr-12",
            error ? "border-danger" : "border-line",
          )}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {description && <div id={descriptionId}>{description}</div>}
      {error && (
        <p id={errorId} className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
