import { NextResponse } from "next/server";
import { getTeamEvents } from "@/lib/robotevents/events";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import { findCurrentSeason } from "@/lib/robotevents/season";
import { findProgram, type ProgramCode } from "@/lib/robotevents/programs";
import { timingOf } from "@/lib/school-match";
import type { SchoolEventItem, SchoolTeam } from "@/lib/school";

const PROGRAMS: ProgramCode[] = ["VIQRC", "V5RC"];

export type TeamSearchResult = { team: SchoolTeam; seasonId: number; events: SchoolEventItem[] };

/**
 * GET /api/school/team-search?number=2989A → the team in VEX IQ and/or V5
 * (no need to pick a league) + its current-season events, live first.
 */
export async function GET(req: Request) {
  const number = new URL(req.url).searchParams.get("number")?.trim().toUpperCase();
  if (!number || !/^[0-9]{1,6}[A-Z]?$/.test(number)) {
    return NextResponse.json({ error: "invalid team number" }, { status: 400 });
  }
  try {
    const results: TeamSearchResult[] = [];
    for (const program of PROGRAMS) {
      const def = findProgram(program)!;
      const [t] = await lookupTeamsByNumbers([number], def.id);
      if (!t) continue;
      const season = await findCurrentSeason(def.id);
      const events = await getTeamEvents(t.id, season.id).catch(() => []);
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
      const order = { live: 0, upcoming: 1, past: 2 } as const;
      results.push({
        team,
        seasonId: season.id,
        events: events
          .map<SchoolEventItem>((e) => ({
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
          }))
          .sort((a, b) => {
            if (a.timing !== b.timing) return order[a.timing] - order[b.timing];
            const ta = new Date(a.event.start ?? 0).getTime();
            const tb = new Date(b.event.start ?? 0).getTime();
            return a.timing === "past" ? tb - ta : ta - tb;
          }),
      });
    }
    if (!results.length) {
      return NextResponse.json({ error: `Team ${number} not found` }, { status: 404 });
    }
    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
