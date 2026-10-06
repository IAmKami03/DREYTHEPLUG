import type { IconType } from "react-icons";
import {
  SiApple,
  SiDell,
  SiGoogle,
  SiHp,
  SiJbl,
  SiLenovo,
  SiPlaystation,
  SiSamsung,
  SiSony,
  SiXiaomi,
} from "react-icons/si";

/**
 * Brand logos from Simple Icons (react-icons). Brands without an icon there
 * (Tecno, Infinix, Anker, Oraimo, Microsoft, Nintendo…) show their name only.
 */
const BRAND_ICONS: Record<string, IconType> = {
  apple: SiApple,
  samsung: SiSamsung,
  google: SiGoogle,
  xiaomi: SiXiaomi,
  hp: SiHp,
  dell: SiDell,
  lenovo: SiLenovo,
  jbl: SiJbl,
  sony: SiSony,
  playstation: SiPlaystation,
};

export function BrandMark({ slug, name }: { slug: string; name: string }) {
  const Icon = BRAND_ICONS[slug];
  return (
    <span className="flex flex-col items-center gap-2">
      {Icon ? (
        <Icon className="size-8 text-ink" aria-hidden="true" />
      ) : (
        <span className="flex h-8 items-center font-display text-lg text-ink" aria-hidden="true">
          {name}
        </span>
      )}
      <span className={Icon ? "text-sm font-medium" : "sr-only"}>{name}</span>
    </span>
  );
}
