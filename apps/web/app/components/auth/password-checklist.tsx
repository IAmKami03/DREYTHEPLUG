import { Check, Circle } from "lucide-react";
import { cn } from "~/lib/cn";

/** The same rules as passwordSchema in @dtp/shared, shown live while typing. */
export const passwordRules = [
  { label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { label: "A letter", test: (p: string) => /[A-Za-z]/.test(p) },
  { label: "A number", test: (p: string) => /[0-9]/.test(p) },
] as const;

export function PasswordChecklist({ password }: { password: string }) {
  return (
    <ul className="grid gap-1 text-xs sm:grid-cols-3" aria-label="Password requirements">
      {passwordRules.map(({ label, test }) => {
        const met = test(password);
        const Icon = met ? Check : Circle;
        return (
          <li
            key={label}
            className={cn("flex items-center gap-1.5", met ? "text-success" : "text-muted")}
          >
            <Icon className="size-3.5 shrink-0" strokeWidth={met ? 3 : 2} aria-hidden="true" />
            <span>
              {label}
              <span className="sr-only">{met ? " (done)" : " (not yet)"}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
