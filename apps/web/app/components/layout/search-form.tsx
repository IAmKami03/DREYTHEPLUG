import { Form } from "react-router";
import { Search } from "lucide-react";
import { cn } from "~/lib/cn";

/** Plain GET form so search works without JavaScript; autosuggest arrives in Phase 2. */
export function SearchForm({ className, id }: { className?: string; id: string }) {
  return (
    <Form method="get" action="/search" role="search" className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        Search products
      </label>
      <input
        id={id}
        type="search"
        name="q"
        placeholder="Search phones, laptops, accessories…"
        className="h-11 w-full rounded-xl border border-line bg-surface pr-12 pl-4 text-base text-ink outline-none placeholder:text-muted focus:border-secondary focus:bg-white focus:ring-2 focus:ring-secondary/30"
      />
      <button
        type="submit"
        className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-primary hover:text-secondary"
        aria-label="Search"
      >
        <Search className="size-5" aria-hidden="true" />
      </button>
    </Form>
  );
}
