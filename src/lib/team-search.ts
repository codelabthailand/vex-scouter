import { cachedDoc } from "@/lib/doc-cache";
import { getTeamEvents } from "@/lib/robotevents/events";
import { findProgram, type ProgramCode } from "@/lib/robotevents/programs";
import { findCurrentSeason } from "@/lib/robotevents/season";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import type { SchoolEventItem, SchoolTeam } from "@/lib/school";
import { byTiming, timingOf } from "@/lib/school-match";

const PROGRAMS: ProgramCode[] = ["VIQRC", "V5RC"];

export type TeamSearchResult = { team: SchoolTeam; seasonId: number; events: SchoolEventItem[] };
export const searchKey = (number: string) => `search:${number}`;

/** A team in one league + its events this season; null = no such team there. */
async function inProgram(number: string, program: ProgramCode): Promise<TeamSearchResult | null> {
  const def = findProgram(program)!;
  const [t] = await lookupTeamsByNumbers([number], def.id);
  if (!t) return null;
  const season = await findCurrentSeason(def.id);
  // A refused event list is an error, never "this team has no events".
  const events = await getTeamEvents(t.id, season.id, 0);
  const team: SchoolTeam = {
    id: t.id,
    number: t.number,
    teamName: t.team_name ?? null,
    organization: t.organization?.trim() ?? null,
    grade: t.grade ?? null,
    country: t.location?.country ?? null,
    registered: t.registered ?? false,
    program,
  };
  return {
    team,
    seasonId: season.id,
    events: events.map((e) => ({
      event: {
        id: e.id,
        name: e.name,
        start: e.start ?? null,
        end: e.end ?? null,
        city: e.location?.city ?? null,
        country: e.location?.country ?? null,
      },
      program,
      timing: timingOf(e),
      teams: [team],
    })),
  };
}

/** Find a team number in VEX IQ and V5. Kept in Supabase 6 h (new entries appear slowly). [] = not found. */
export async function searchTeam(number: string): Promise<TeamSearchResult[]> {
  const { data } = await cachedDoc<TeamSearchResult[]>({
    key: searchKey(number),
    ttl: () => 6 * 3600,
    complete: (d) => d.length > 0,
    build: async () => (await Promise.all(PROGRAMS.map((p) => inProgram(number, p)))).filter((x) => x !== null),
  });
  // Live / next / past by today's date, not by the day it was stored.
  return data.map((r) => ({ ...r, events: byTiming(r.events) }));
}
