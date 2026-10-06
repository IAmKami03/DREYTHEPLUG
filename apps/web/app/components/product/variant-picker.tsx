import type { Variant } from "@dtp/shared";
import { cn } from "~/lib/cn";
import { choose, DIMENSION_LABELS, optionsFor, optionState, selectionOf } from "~/lib/variants";

interface Props {
  variants: Variant[];
  selected: Variant | undefined;
  onSelect: (variant: Variant) => void;
}

/** Storage / RAM / colour buttons. Combinations that don't exist are shown faded. */
export function VariantPicker({ variants, selected, onSelect }: Props) {
  const options = optionsFor(variants);
  const current = selectionOf(selected);
  if (variants.length <= 1 && options.every((o) => o.values.length <= 1)) {
    return null;
  }
  return (
    <div className="space-y-5">
      {options.map(({ dimension, values }) => (
        <fieldset key={dimension}>
          <legend className="mb-2 text-sm font-semibold">
            {DIMENSION_LABELS[dimension]}
            {current[dimension] && (
              <span className="ml-1 font-normal text-muted">: {current[dimension]}</span>
            )}
          </legend>
          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label={DIMENSION_LABELS[dimension]}
          >
            {values.map((value) => {
              const state = optionState(variants, current, dimension, value);
              const isSelected = current[dimension] === value;
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`${value}${state === "out_of_stock" ? " (out of stock)" : state === "unavailable" ? " (not available with current choices)" : ""}`}
                  onClick={() => {
                    const next = choose(variants, current, dimension, value);
                    if (next) onSelect(next);
                  }}
                  className={cn(
                    "min-h-11 rounded-xl border px-4 text-sm font-medium transition-colors",
                    isSelected
                      ? "border-primary bg-surface text-primary ring-1 ring-primary"
                      : "border-line bg-white text-ink hover:border-secondary",
                    state !== "available" && !isSelected && "text-muted",
                    state === "out_of_stock" && "line-through decoration-muted",
                    state === "unavailable" && "border-dashed",
                  )}
                >
                  {value}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
