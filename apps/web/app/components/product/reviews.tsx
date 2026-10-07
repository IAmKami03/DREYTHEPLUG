import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Star } from "lucide-react";
import type { Paginated, Review } from "@dtp/shared";
import { api } from "~/lib/api";
import { useMe } from "~/lib/auth";
import { cn } from "~/lib/cn";
import { apiErrorToForm, parseForm, type FieldErrors } from "~/lib/form";
import { RatingStars } from "../catalog/badges";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";

function ReviewForm({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const submit = useMutation({
    mutationFn: (body: unknown) =>
      api<{ message: string }>(`/catalog/products/${slug}/reviews`, { method: "POST", body }),
  });

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    // Loaded on submit, so the validation library isn't part of every product page.
    const { reviewInputSchema } = await import("@dtp/shared");
    const { data, errors: fieldErrors } = parseForm(reviewInputSchema, {
      ...raw,
      rating: rating || undefined,
    });
    if (fieldErrors) return setErrors(fieldErrors);
    setErrors({});
    try {
      const res = await submit.mutateAsync(data);
      setMessage({ tone: "success", text: res.message });
      form.reset();
      setRating(0);
      void qc.invalidateQueries({ queryKey: ["reviews", slug] });
    } catch (err) {
      const { fields, message: msg } = apiErrorToForm(err);
      setErrors(fields);
      setMessage({ tone: "error", text: msg });
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="space-y-4 rounded-[var(--radius-card)] border border-line p-5"
    >
      <h3 className="font-semibold">Write a review</h3>
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <fieldset>
        <legend className="mb-1 text-sm font-medium">Your rating</legend>
        <div className="flex gap-1" role="radiogroup" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n > 1 ? "s" : ""}`}
              onClick={() => setRating(n)}
              className="rounded p-1"
            >
              <Star
                className={cn("size-7", n <= rating ? "fill-primary text-primary" : "text-line")}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
        {errors.rating && <p className="mt-1 text-sm text-danger">{errors.rating}</p>}
      </fieldset>
      <label className="block text-sm font-medium">
        Title (optional)
        <input
          name="title"
          maxLength={100}
          className="mt-1 h-11 w-full rounded-xl border border-line px-3 text-base"
        />
      </label>
      <label className="block text-sm font-medium">
        Review
        <textarea
          name="body"
          rows={4}
          maxLength={2000}
          aria-invalid={errors.body ? true : undefined}
          className={cn(
            "mt-1 w-full rounded-xl border px-3 py-2 text-base",
            errors.body ? "border-danger" : "border-line",
          )}
        />
        {errors.body && (
          <span className="mt-1 block text-sm font-normal text-danger">{errors.body}</span>
        )}
      </label>
      <Button type="submit" loading={submit.isPending}>
        Submit review
      </Button>
    </form>
  );
}

export function Reviews({
  slug,
  ratingAvg,
  ratingCount,
}: {
  slug: string;
  ratingAvg: number;
  ratingCount: number;
}) {
  const { data: user } = useMe();
  const location = useLocation();
  const query = useInfiniteQuery({
    queryKey: ["reviews", slug],
    queryFn: ({ pageParam }) =>
      api<Paginated<Review>>(`/catalog/products/${slug}/reviews?page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
  });
  const reviews = query.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div>
        {ratingCount > 0 ? (
          <div className="mb-6 flex items-center gap-3">
            <span className="text-4xl font-bold">{ratingAvg.toFixed(1)}</span>
            <div>
              <RatingStars rating={ratingAvg} size="md" />
              <p className="text-sm text-muted">
                {ratingCount} review{ratingCount === 1 ? "" : "s"}
              </p>
            </div>
          </div>
        ) : (
          <p className="mb-6 text-muted">No reviews yet. Be the first to share your experience.</p>
        )}
        <ul className="divide-y divide-line">
          {reviews.map((r) => (
            <li key={r.id} className="py-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <RatingStars rating={r.rating} />
                {r.title && <p className="font-semibold">{r.title}</p>}
              </div>
              <p className="mt-2 whitespace-pre-line text-ink">{r.body}</p>
              <p className="mt-2 flex items-center gap-2 text-xs text-muted">
                {r.userName} ·{" "}
                {new Date(r.createdAt).toLocaleDateString("en-NG", { dateStyle: "medium" })}
                {r.verifiedPurchase && (
                  <span className="inline-flex items-center gap-1 font-medium text-success">
                    <BadgeCheck className="size-3.5" aria-hidden="true" /> Verified purchase
                  </span>
                )}
              </p>
            </li>
          ))}
        </ul>
        {query.hasNextPage && (
          <Button
            variant="outline"
            onClick={() => query.fetchNextPage()}
            loading={query.isFetchingNextPage}
          >
            Show more reviews
          </Button>
        )}
      </div>
      <div>
        {user ? (
          <ReviewForm slug={slug} />
        ) : (
          <div className="rounded-[var(--radius-card)] bg-surface p-5 text-sm">
            <p className="font-semibold">Own this product?</p>
            <p className="mt-1 text-muted">
              <Link
                to={`/sign-in?redirect=${encodeURIComponent(location.pathname)}`}
                className="font-semibold text-primary hover:underline"
              >
                Sign in
              </Link>{" "}
              to write a review.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
