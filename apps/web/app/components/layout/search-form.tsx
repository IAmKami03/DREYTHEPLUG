import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Form, useNavigate, useSearchParams } from "react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, Tag } from "lucide-react";
import type { SuggestResponse } from "@dtp/shared";
import { api } from "~/lib/api";
import { cn } from "~/lib/cn";
import { imageUrl } from "~/lib/images";
import { formatPrice } from "~/lib/money";
import { CategoryIcon } from "../catalog/product-image";

interface Option {
  key: string;
  href: string;
  label: string;
  kind: "product" | "category" | "brand";
  image?: string;
  price?: number;
  slug?: string;
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function toOptions(data: SuggestResponse | undefined): Option[] {
  if (!data) return [];
  return [
    ...data.products.map((p) => ({
      key: `p-${p.id}`,
      href: `/product/${p.slug}`,
      label: p.name,
      kind: "product" as const,
      image: p.image?.url,
      price: p.minPrice,
    })),
    ...data.categories.map((c) => ({
      key: `c-${c.id}`,
      href: `/category/${c.slug}`,
      label: c.name,
      kind: "category" as const,
      slug: c.slug,
    })),
    ...data.brands.map((b) => ({
      key: `b-${b.id}`,
      href: `/brand/${b.slug}`,
      label: b.name,
      kind: "brand" as const,
    })),
  ];
}

/**
 * Search box with autosuggest (WAI-ARIA combobox). Without JavaScript it is a
 * plain GET form to /search.
 */
export function SearchForm({ className, id }: { className?: string; id: string }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const listId = useId();
  const [value, setValue] = useState(params.get("q") ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapper = useRef<HTMLDivElement>(null);
  const term = useDebounced(value.trim(), 200);

  const { data } = useQuery({
    queryKey: ["suggest", term],
    queryFn: () => api<SuggestResponse>(`/catalog/products/suggest?q=${encodeURIComponent(term)}`),
    enabled: term.length >= 2,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const options = term.length >= 2 ? toOptions(data) : [];
  const showList = open && options.length > 0;

  // Close when clicking outside.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  function go(href: string) {
    setOpen(false);
    setActive(-1);
    navigate(href);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (options.length ? (i + 1) % options.length : -1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (options.length ? (i <= 0 ? options.length - 1 : i - 1) : -1));
    } else if (e.key === "Enter" && showList && active >= 0) {
      e.preventDefault();
      go(options[active]!.href);
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  const activeId = active >= 0 && showList ? `${listId}-${active}` : undefined;

  return (
    <div ref={wrapper} className={cn("relative", className)}>
      <Form method="get" action="/search" role="search" onSubmit={() => setOpen(false)}>
        <label htmlFor={id} className="sr-only">
          Search products
        </label>
        <input
          id={id}
          type="search"
          name="q"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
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

      <ul
        id={listId}
        role="listbox"
        aria-label="Suggestions"
        hidden={!showList}
        className="absolute inset-x-0 top-full z-40 mt-1 max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-lg"
      >
        {options.map((o, i) => {
          return (
            <li
              key={o.key}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => go(o.href)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex cursor-pointer items-center gap-3 px-3 py-2 text-sm",
                i === active && "bg-surface",
              )}
            >
              {o.kind === "product" ? (
                o.image ? (
                  <img
                    src={imageUrl(o.image, 80)}
                    alt=""
                    width={40}
                    height={40}
                    className="size-10 rounded-md object-contain"
                  />
                ) : (
                  <span className="size-10 rounded-md bg-surface" aria-hidden="true" />
                )
              ) : (
                <span
                  className="flex size-10 items-center justify-center rounded-md bg-surface text-secondary"
                  aria-hidden="true"
                >
                  {o.kind === "category" ? (
                    <CategoryIcon slug={o.slug} className="size-5" />
                  ) : (
                    <Tag className="size-5" />
                  )}
                </span>
              )}
              <span className="flex-1">
                <span className="block font-medium text-ink">{o.label}</span>
                <span className="block text-xs text-muted">
                  {o.kind === "product" && o.price !== undefined
                    ? formatPrice(o.price)
                    : o.kind === "category"
                      ? "Category"
                      : "Brand"}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
