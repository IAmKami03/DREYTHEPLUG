import type { SalesOverview } from "@dtp/shared";

/** Short label for a bucket key (YYYY-MM-DD or YYYY-MM). */
export function bucketLabel(key: string, bucket: SalesOverview["bucket"]): string {
  const date = new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00Z`);
  const opts: Intl.DateTimeFormatOptions =
    bucket === "month"
      ? { month: "short", year: "numeric", timeZone: "UTC" }
      : { day: "numeric", month: "short", timeZone: "UTC" };
  const label = date.toLocaleDateString("en-NG", opts);
  return bucket === "week" ? `Week of ${label}` : label;
}

/** Percentage change, or undefined when there's nothing to compare with. */
export function change(current: number, previous: number): number | undefined {
  if (previous === 0) return undefined;
  return Math.round(((current - previous) / previous) * 100);
}
