import type { SchoolTeam } from "@/lib/school";
import { readLocal, writeLocal } from "@/lib/school-match";

/** CodeLab's registered teams (picker, names of linked teams): last copy kept on the device. */
const KEY = "vex-scout:codelab-teams";
let asked: Promise<SchoolTeam[]> | null = null;

export const storedCodelabTeams = (): SchoolTeam[] => readLocal<SchoolTeam[]>(KEY) ?? [];

export function loadCodelabTeams(): Promise<SchoolTeam[]> {
  asked ??= fetch("/api/school/roster")
    .then(async (r) => {
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Failed to load teams");
      const teams = (j.teams ?? []) as SchoolTeam[];
      writeLocal(KEY, teams);
      return teams;
    })
    .catch((e) => {
      asked = null; // ask again next time
      throw e;
    });
  return asked;
}
