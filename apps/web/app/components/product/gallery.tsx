import { useState } from "react";
import type { ProductImage as Img } from "@dtp/shared";
import { cn } from "~/lib/cn";
import { imageUrl } from "~/lib/images";
import { ProductImage } from "../catalog/product-image";

export function Gallery({
  images,
  name,
  categorySlug,
}: {
  images: Img[];
  name: string;
  categorySlug: string;
}) {
  const [active, setActive] = useState(0);
  const current = images[active];
  return (
    <div className="flex flex-col gap-3">
      <ProductImage
        image={current}
        alt={name}
        categorySlug={categorySlug}
        sizes="(min-width: 1024px) 50vw, 100vw"
        widths={[400, 640, 900, 1200]}
        priority
        className="rounded-[var(--radius-card)] border border-line"
      />
      {images.length > 1 && (
        <ul className="relative flex gap-2 overflow-x-auto pb-1" aria-label="Product images">
          {images.map((img, i) => (
            <li key={img.url} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Show image ${i + 1} of ${images.length}`}
                aria-current={i === active || undefined}
                className={cn(
                  "size-16 overflow-hidden rounded-lg border bg-white sm:size-20",
                  i === active
                    ? "border-primary ring-1 ring-primary"
                    : "border-line hover:border-secondary",
                )}
              >
                <img
                  src={imageUrl(img.url, 160)}
                  alt=""
                  loading="lazy"
                  width={80}
                  height={80}
                  className="size-full object-contain"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
