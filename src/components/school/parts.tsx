"use client";

import { cn } from "@/lib/utils";
import type { ProgramCode } from "@/lib/robotevents/programs";
import { SCHOOL_PROGRAMS } from "@/lib/school";
import { fmtRange } from "@/lib/school-match";

/** Pulsing dot = live; takes the surrounding text colour (red text → red dot, white on a red pill). */
export function LiveDot() {
  return (
    <span className="relative flex h-2.5 w-2.5 shrink-0">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-current" />
    </span>
  );
}

/** Official VEX IQ / VEX V5 logo for a program. */
export function ProgramLogo({ program, className }: { program: ProgramCode; className?: string }) {
  const p = SCHOOL_PROGRAMS.find((x) => x.program === program);
  if (!p) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={p.logo} alt={p.label} className={cn("h-8 w-auto", className)} />;
}

/** VEX IQ | VEX V5 switch, shown as logos. */
export function ProgramTabs({
  value,
  onChange,
  counts,
  size = "md",
}: {
  value: ProgramCode;
  onChange: (p: ProgramCode) => void;
  counts?: Partial<Record<ProgramCode, number>>;
  /** "lg": full-width, taller tabs with bigger logos (Favorites — owner). */
  size?: "md" | "lg";
}) {
  const lg = size === "lg";
  return (
    <div className={cn("app-card p-1", lg ? "grid grid-cols-2 gap-1" : "inline-flex")}>
      {SCHOOL_PROGRAMS.map((p) => {
        const on = p.program === value;
        return (
          <button
            key={p.program}
            type="button"
            onClick={() => onChange(p.program)}
            aria-pressed={on}
            className={cn(
              "flex items-center justify-center gap-2 rounded-md px-3 transition-colors",
              lg ? "py-2.5" : "py-1.5",
              on ? "bg-muted shadow-sm" : "opacity-50 hover:opacity-80",
            )}
          >
            <ProgramLogo program={p.program} className={lg ? "h-9" : "h-7"} />
            {counts?.[p.program] != null && (
              <span className={cn("font-mono font-semibold", lg ? "text-base" : "text-sm")}>{counts[p.program]}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Calendar page with the event's days, big: "ม.ค. / 9–10". `muted` = over. */
export function DateTile({
  start,
  end,
  locale,
  size = "md",
  muted = false,
}: {
  start?: string | null;
  end?: string | null;
  locale?: string;
  size?: "md" | "lg";
  muted?: boolean;
}) {
  if (!start) return null;
  const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString(locale, o);
  const both = (o: Intl.DateTimeFormatOptions) => {
    const a = part(start, o);
    const b = end ? part(end, o) : a;
    return a === b ? a : `${a}–${b}`;
  };
  return (
    <span className="date-tile" data-size={size} data-muted={muted} role="img" aria-label={fmtRange(start, end, locale)}>
      <span className="date-tile-month">{both({ month: "short" })}</span>
      <span className="date-tile-day">{both({ day: "numeric" })}</span>
    </span>
  );
}
