/**
 * VEX alliance colours — the ONE place that maps a side to classes.
 * Tokens `alliance-red` / `alliance-blue` live in globals.css (@theme).
 * IQ teamwork matches have no side → "none".
 */
export type Alliance = "red" | "blue" | "none";

export function toAlliance(color: string | null | undefined): Alliance {
  return color === "red" || color === "blue" ? color : "none";
}

export function otherAlliance(a: Alliance): Alliance {
  return a === "red" ? "blue" : a === "blue" ? "red" : "none";
}

/** Solid chip for a team on that side (full background, owner's choice). */
export const ALLIANCE_CHIP: Record<Alliance, string> = {
  red: "border-transparent bg-alliance-red text-white",
  blue: "border-transparent bg-alliance-blue text-white",
  none: "border-border bg-muted text-foreground",
};

/** Secondary text (team name) inside a chip of that side. */
export const ALLIANCE_CHIP_SUB: Record<Alliance, string> = {
  red: "text-white/80",
  blue: "text-white/80",
  none: "text-muted-foreground",
};

/** Text colour for a side label ("Red", "Blue"). */
export const ALLIANCE_TEXT: Record<Alliance, string> = {
  red: "text-alliance-red",
  blue: "text-alliance-blue",
  none: "text-muted-foreground",
};
