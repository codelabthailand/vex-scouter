import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Cut text to `max` characters (by code point, so Thai/Chinese count right) + "…". */
export function shortText(s: string, max: number): string {
  const chars = Array.from(s.trim());
  return chars.length > max ? chars.slice(0, max).join("").trimEnd() + "…" : chars.join("");
}
