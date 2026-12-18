import type { ProgramCode } from "@/lib/robotevents/programs";

/**
 * Our school's team numbers — one place to edit. A prefix covers every
 * lettered team under it (2989 → 2989A … 2989Z).
 */
export const SCHOOL_NAME = "CodeLab";

export const SCHOOL_PREFIXES: { program: ProgramCode; prefixes: string[] }[] = [
  { program: "VIQRC", prefixes: ["2999", "3888"] },
  { program: "V5RC", prefixes: ["2989"] },
];

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function expandPrefix(prefix: string): string[] {
  return LETTERS.map((l) => `${prefix}${l}`);
}
