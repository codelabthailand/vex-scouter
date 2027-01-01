"use client";

import { cn } from "@/lib/utils";

/** The one on/off switch (settings rows, header toggles). */
export function Switch({
  checked,
  onChange,
  label,
  size = "md",
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  /** Accessible name when no visible <label> wraps it. */
  label?: string;
  /** lg = the switch is the point of the card. */
  size?: "md" | "lg";
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative shrink-0 rounded-full transition-colors",
        size === "lg" ? "h-8 w-14" : "h-6 w-11",
        checked ? "bg-primary" : "bg-input",
        className,
      )}
    >
      <span
        className={cn(
          "absolute left-0 top-0.5 rounded-full bg-white shadow transition-transform",
          size === "lg" ? "h-7 w-7" : "h-5 w-5",
          !checked ? "translate-x-0.5" : size === "lg" ? "translate-x-6.5" : "translate-x-5.5",
        )}
      />
    </button>
  );
}
