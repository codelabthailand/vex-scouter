import { NextResponse } from "next/server";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import { findProgram, type ProgramCode } from "@/lib/robotevents/programs";
import { SCHOOL_PREFIXES, expandPrefix } from "@/lib/school";

export type SchoolTeam = {
  id: number;
  number: string;
  teamName: string | null;
  organization: string | null;
  grade: string | null;
  registered: boolean;
  program: ProgramCode;
};

/**
 * GET /api/school/teams → every team under our prefixes (lib/school.ts),
 * looked up by number (A–Z per prefix) in its program.
 */
export async function GET() {
  try {
    const lists = await Promise.all(
      SCHOOL_PREFIXES.map(async ({ program, prefixes }) => {
        const def = findProgram(program)!;
        const numbers = prefixes.flatMap(expandPrefix);
        const teams = await lookupTeamsByNumbers(numbers, def.id);
        return teams.map<SchoolTeam>((t) => ({
          id: t.id,
          number: t.number,
          teamName: t.team_name ?? null,
          organization: t.organization?.trim() ?? null,
          grade: t.grade ?? null,
          registered: t.registered ?? false,
          program,
        }));
      }),
    );
    return NextResponse.json({ teams: lists.flat() });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
