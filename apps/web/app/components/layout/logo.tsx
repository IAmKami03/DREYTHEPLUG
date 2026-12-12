import { Link } from "react-router";
import { logoWithText } from "~/lib/brand-assets.generated";
import { cn } from "~/lib/cn";

/**
 * The official Dreytheplug logo file (never redrawn). Height is set with a
 * Tailwind class (default h-9); on very narrow screens it shrinks to fit
 * instead of pushing the header wider than the viewport.
 */
export function Logo({ className = "h-9" }: { className?: string }) {
  return (
    <Link
      to="/" // The logo file has a white background, so in dark mode it sits on a white tile.
      className="inline-flex min-w-0 shrink items-center dark:rounded-lg dark:bg-white dark:px-1.5 dark:py-1"
      aria-label="Dreytheplug home"
    >
      <picture className="contents">
        <source srcSet={logoWithText.src} type="image/webp" />
        <img
          src={logoWithText.fallbackSrc}
          alt="Dreytheplug"
          width={logoWithText.width}
          height={logoWithText.height}
          fetchPriority="high"
          decoding="async"
          className={cn("w-auto max-w-full object-contain object-left", className)}
        />
      </picture>
    </Link>
  );
}
