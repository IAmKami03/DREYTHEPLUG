import { Heart } from "lucide-react";
import { ProductGrid } from "~/components/catalog/product-card";
import { ButtonLink } from "~/components/ui/button";
import { useWishlist } from "~/lib/account";

export default function AccountWishlist() {
  const { data, isPending } = useWishlist();
  return (
    <>
      <h1 className="font-display text-2xl">Wishlist</h1>
      <p className="mt-1 text-sm text-muted">
        Tap the heart on any product to save it here. Tap it again to remove it.
      </p>
      <div className="mt-6">
        {isPending ? (
          <p className="text-muted">Loading…</p>
        ) : !data?.length ? (
          <div className="rounded-[var(--radius-card)] bg-surface p-8 text-center">
            <Heart className="mx-auto size-8 text-secondary" aria-hidden="true" />
            <p className="mt-3 font-medium">Nothing saved yet</p>
            <ButtonLink to="/" className="mt-4">
              Browse gadgets
            </ButtonLink>
          </div>
        ) : (
          <ProductGrid products={data} headingLevel={2} />
        )}
      </div>
    </>
  );
}
