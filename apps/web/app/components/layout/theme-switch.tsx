import { useEffect, useId, useRef, useState } from "react";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { cn } from "~/lib/cn";
import { useTheme, type ThemeChoice } from "~/lib/theme";

const OPTIONS: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

/**
 * System / Light / Dark as native radio buttons (arrow keys move between them).
 * "segmented" is a compact row for the footer and admin sidebar; "list" is the
 * stacked version inside the header menu.
 */
export function ThemeOptions({
  layout = "segmented",
  className,
}: {
  layout?: "segmented" | "list";
  className?: string;
}) {
  const [choice, setChoice] = useTheme();
  const name = useId();
  const segmented = layout === "segmented";

  return (
    <fieldset className={className}>
      <legend className={segmented ? "mb-2 text-sm font-semibold text-ink" : "sr-only"}>
        Theme
      </legend>
      <div
        className={cn(
          segmented
            ? "inline-flex gap-1 rounded-xl border border-line bg-card p-1"
            : "flex flex-col gap-0.5",
        )}
      >
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-lg text-sm font-medium transition-colors",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-secondary",
              segmented ? "px-2.5 py-1.5" : "px-3 py-2",
              choice === value
                ? "bg-surface text-primary"
                : "text-muted hover:bg-surface hover:text-ink",
            )}
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={choice === value}
              onChange={() => setChoice(value)}
              className="sr-only"
            />
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Header icon button that opens the theme options. */
export function ThemeMenu({ buttonClassName }: { buttonClassName?: string }) {
  const [choice] = useTheme();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const Icon = OPTIONS.find((o) => o.value === choice)?.icon ?? Monitor;
  const label = OPTIONS.find((o) => o.value === choice)?.label ?? "System";

  useEffect(() => {
    if (!open) return;
    // Close when a click or keyboard focus lands outside the menu.
    const onOutside = (e: Event) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onOutside);
    document.addEventListener("focusin", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onOutside);
      document.removeEventListener("focusin", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        aria-label={`Theme: ${label}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon className="size-6" aria-hidden="true" />
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute right-0 z-40 mt-2 w-40 rounded-xl border border-line bg-card p-1.5 shadow-lg"
      >
        <ThemeOptions layout="list" />
      </div>
    </div>
  );
}
