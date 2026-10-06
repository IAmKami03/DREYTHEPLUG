import {
  Cable,
  Gamepad2,
  Headphones,
  ImageOff,
  Laptop,
  type LucideIcon,
  type LucideProps,
  Smartphone,
  Tablet,
} from "lucide-react";
import type { ProductImage as Img } from "@dtp/shared";
import { cn } from "~/lib/cn";
import { imageSrcSet, imageUrl } from "~/lib/images";

const categoryIcons: Record<string, LucideIcon> = {
  phones: Smartphone,
  laptops: Laptop,
  tablets: Tablet,
  accessories: Cable,
  "audio-wearables": Headphones,
  gaming: Gamepad2,
};

/** Lucide icon for a category slug (neutral fallback for unknown categories). */
export function CategoryIcon({ slug, ...props }: { slug: string | undefined } & LucideProps) {
  const Icon = (slug && categoryIcons[slug]) || ImageOff;
  return <Icon {...props} />;
}

interface Props {
  image?: Img;
  alt: string;
  categorySlug?: string;
  /** CSS sizes attribute, e.g. "(min-width: 1024px) 25vw, 50vw". */
  sizes: string;
  widths?: number[];
  priority?: boolean;
  className?: string;
}

/**
 * Square product image on a light surface. Products without photos show a
 * neutral category icon instead of a broken image.
 */
export function ProductImage({
  image,
  alt,
  categorySlug,
  sizes,
  widths = [200, 320, 480, 640, 800],
  priority = false,
  className,
}: Props) {
  if (!image) {
    return (
      <div
        role="img"
        aria-label={`${alt} (photo coming soon)`}
        className={cn("flex aspect-square items-center justify-center bg-surface", className)}
      >
        <CategoryIcon
          slug={categorySlug}
          className="size-1/3 text-secondary/40"
          strokeWidth={1.25}
          aria-hidden="true"
        />
      </div>
    );
  }
  return (
    <div className={cn("aspect-square overflow-hidden bg-white", className)}>
      <img
        src={imageUrl(image.url, widths[Math.floor(widths.length / 2)] ?? 480)}
        srcSet={imageSrcSet(image.url, widths)}
        sizes={sizes}
        alt={image.alt || alt}
        width={image.width ?? 800}
        height={image.height ?? 800}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className="size-full object-contain"
      />
    </div>
  );
}
