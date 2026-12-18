"use client";

import { cn } from "@/lib/utils";

export type FilterPill<T extends string | number | boolean | null> = {
  value: T;
  label: React.ReactNode;
  /** Shown after the label, e.g. how many rows this filter keeps. */
  count?: number;
  /** Team numbers etc. — digits font. */
  mono?: boolean;
};

/**
 * The one row of pill filters (All / team numbers / divisions / live only).
 * Scrolls sideways on phones; selected pill = primary.
 */
export function FilterPills<T extends string | number | boolean | null>({
  options,
  value,
  onChange,
  className,
}: {
  options: FilterPill<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1", className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold transition-colors",
              on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground",
            )}
          >
            <span className={cn(o.mono && "fact")}>{o.label}</span>
            {o.count != null && <span className="font-mono tabular-nums opacity-80">{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
