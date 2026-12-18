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

/** Tinted box/chip for a team on that side. */
export const ALLIANCE_CHIP: Record<Alliance, string> = {
  red: "border-alliance-red/40 bg-alliance-red/10",
  blue: "border-alliance-blue/40 bg-alliance-blue/10",
  none: "border-border bg-background",
};

/** Text colour for a side label ("Red", "Blue"). */
export const ALLIANCE_TEXT: Record<Alliance, string> = {
  red: "text-alliance-red",
  blue: "text-alliance-blue",
  none: "text-muted-foreground",
};
