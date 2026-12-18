"use client";

import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProgramCode } from "@/lib/robotevents/programs";
import { SCHOOL_PROGRAMS } from "@/lib/school";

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
}: {
  value: ProgramCode;
  onChange: (p: ProgramCode) => void;
  counts?: Partial<Record<ProgramCode, number>>;
}) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-card p-1">
      {SCHOOL_PROGRAMS.map((p) => {
        const on = p.program === value;
        return (
          <button
            key={p.program}
            type="button"
            onClick={() => onChange(p.program)}
            aria-pressed={on}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-1.5 transition-colors",
              on ? "bg-muted shadow-sm" : "opacity-50 hover:opacity-80",
            )}
          >
            <ProgramLogo program={p.program} className="h-7" />
            {counts?.[p.program] != null && (
              <span className="font-mono text-sm font-semibold">{counts[p.program]}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Round refresh icon button for an AppHeader action. */
export function RefreshButton({
  loading,
  onClick,
  label,
}: {
  loading: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      aria-label={label}
      className="flex h-10 w-10 items-center justify-center rounded-full text-primary hover:bg-muted disabled:opacity-60"
    >
      <RefreshCw className={cn("h-5 w-5", loading && "animate-spin")} />
    </button>
  );
}
