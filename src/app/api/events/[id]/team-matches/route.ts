import { NextResponse } from "next/server";
import { loadEventData } from "@/lib/event-cache";
import { matchStarted, playOrder, queueFor, summarizeSkills, timingOf } from "@/lib/school-match";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import { findProgram } from "@/lib/robotevents/programs";
import { buildPredictModels } from "@/lib/predict";

// One team at one event: its matches, queue/ETA, event skills, plus
// `teamInfo` { id → number, name, country, rank, record } for every team at
// the event (chips). All event data comes from ONE shared snapshot read
// (lib/event-cache, Supabase) — no RobotEvents round trips while the user waits.
// The client passes a teamId or a team number + program.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const eventId = Number(id);
  if (!Number.isFinite(eventId)) {
    return NextResponse.json({ error: "invalid event id" }, { status: 400 });
  }

  const url = new URL(req.url);
  const teamIdParam = url.searchParams.get("teamId");
  const teamNumber = url.searchParams.get("team")?.trim().toUpperCase();
  const programCode = (url.searchParams.get("program") ?? "V5RC").toUpperCase();

  // Server-Timing: how long each step took (visible in devtools / curl -I).
  const t0 = Date.now();
  const marks: string[] = [];
  const mark = (name: string, from: number) => marks.push(`${name};dur=${Date.now() - from}`);

  try {
    const data = await loadEventData(eventId, { fresh: url.searchParams.get("fresh") === "1" });
    mark("event-data", t0);

    let teamId: number | null = null;
    if (teamIdParam && Number.isFinite(Number(teamIdParam))) teamId = Number(teamIdParam);
    else if (teamNumber) {
      teamId = data.teams.find((t) => t.number.toUpperCase() === teamNumber)?.id ?? null;
      if (teamId == null) {
        const programDef = findProgram(programCode) ?? findProgram("V5RC")!;
        teamId = (await lookupTeamsByNumbers([teamNumber], programDef.id))[0]?.id ?? null;
      }
    }
    if (teamId == null) {
      return NextResponse.json({ error: "missing teamId or team number" }, { status: 400 });
    }

    const matches = data.matches
      .filter((m) => m.alliances.some((a) => a.teams?.some((x) => x.team.id === teamId)))
      .sort(playOrder);

    const teamInfo: Record<
      string,
      {
        number: string;
        name: string | null;
        country?: string | null;
        rank?: number | null;
        record?: { w: number; l: number; t: number } | null;
        avg?: number | null;
        org?: string | null;
      }
    > = {};
    // Baseline: alliance team.name is the team number (roster may be missing).
    for (const m of matches)
      for (const a of m.alliances)
        for (const x of a.teams ?? [])
          if (x.team.name) teamInfo[String(x.team.id)] = { number: x.team.name, name: null };
    for (const t of data.teams) {
      teamInfo[String(t.id)] = {
        number: t.number,
        name: t.team_name ?? null,
        country: t.location?.country ?? null,
        org: t.organization ?? null,
      };
    }
    // Rank (+ V5 W/L/T) of every team in this team's division.
    const divisionId = matches.find((m) => m.division?.id)?.division?.id;
    for (const r of data.rankings) {
      if (divisionId && r.division?.id && r.division.id !== divisionId) continue;
      const ref = teamInfo[String(r.team.id)];
      if (!ref) continue;
      ref.rank = r.rank;
      if (programCode === "V5RC") ref.record = { w: r.wins ?? 0, l: r.losses ?? 0, t: r.ties ?? 0 };
      else ref.avg = r.average_points ?? null; // IQ: no W-L-T, the chip shows the average
    }

    const skills = summarizeSkills(data.skills.filter((k) => k.team.id === teamId));
    // Queue / ETA for the next match — same rule as the coach monitor.
    const next = matches.find((m) => !matchStarted(m));
    const queue = next && data.matches.length ? { matchId: next.id, ...queueFor(data.matches, next) } : null;

    // Win chance / expected score for its upcoming matches (lib/predict) — this division only.
    const predict = buildPredictModels(
      data.matches.filter((m) => !divisionId || m.division?.id === divisionId),
      programCode === "VIQRC",
      Object.fromEntries(data.rankings.map((r) => [String(r.team.id), r.average_points ?? null])),
    );

    mark("total", t0);
    return NextResponse.json(
      { teamId, matches, teamInfo, skills, queue, predict, timing: timingOf(data.event) },
      { headers: { "Server-Timing": marks.join(", ") } },
    );
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
