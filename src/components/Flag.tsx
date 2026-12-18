import { cn } from "@/lib/utils";
import { countryCode } from "@/lib/country-flags";

/**
 * Flat SVG country flag (public/flags/<ISO>.svg, from country-flag-icons, MIT —
 * same set the CodeLab app uses). Renders nothing for an unknown country.
 */
export function Flag({ country, className }: { country: string | null | undefined; className?: string }) {
  const code = countryCode(country);
  if (!code) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/flags/${code}.svg`}
      alt={country ?? code}
      title={country ?? undefined}
      loading="lazy"
      className={cn("inline-block h-3.5 w-[1.3125rem] shrink-0 rounded-[2px] object-cover ring-1 ring-white", className)}
    />
  );
}
