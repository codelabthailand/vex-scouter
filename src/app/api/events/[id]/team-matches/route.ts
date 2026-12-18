import { NextResponse } from "next/server";
import { getDivisionRankings, getEvent, getEventMatches, getEventSkills, getEventTeams, getTeamMatchesAtEvent } from "@/lib/robotevents/events";
import { DATA_AGE, matchStarted, playOrder, queueFor, summarizeSkills, timingOf } from "@/lib/school-match";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import { findProgram } from "@/lib/robotevents/programs";

// Matches played by a specific team at a specific event. The client passes
// either a teamId directly (preferred, no RE lookup) or a team number + program
// (we resolve to an id).
//
// Also returns `teamInfo`: { id → { number, name } } for every team registered
// at the event so the UI can display partner/opponent names without a second
// roundtrip. `getEventTeams` is already cached, so this is cheap.
export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const eventId = Number(id);
  if (!Number.isFinite(eventId)) {
    return NextResponse.json({ error: "invalid event id" }, { status: 400 });
  }

  const url = new URL(req.url);
  const teamIdParam = url.searchParams.get("teamId");
  const teamNumber = url.searchParams.get("team")?.trim().toUpperCase();
  const programCode = (
    url.searchParams.get("program") ?? "V5RC"
  ).toUpperCase();

  try {
    let teamId: number | null = null;

    if (teamIdParam && Number.isFinite(Number(teamIdParam))) {
      teamId = Number(teamIdParam);
    } else if (teamNumber) {
      const programDef = findProgram(programCode) ?? findProgram("V5RC")!;
      const teams = await lookupTeamsByNumbers([teamNumber], programDef.id);
      teamId = teams[0]?.id ?? null;
    }

    if (teamId == null) {
      return NextResponse.json(
        { error: "missing teamId or team number" },
        { status: 400 },
      );
    }

    // Cache age by the event's state (central DATA_AGE): live = seconds.
    const event = await getEvent(eventId).catch(() => null);
    const age = DATA_AGE[event ? timingOf(event) : "live"];
    const [matches, eventTeams, eventSkills] = await Promise.all([
      getTeamMatchesAtEvent(eventId, teamId, age.matches),
      getEventTeams(eventId).catch(() => []),
      getEventSkills(eventId, age.skills).catch(() => []),
    ]);
    const teamInfo: Record<
      string,
      {
        number: string;
        name: string | null;
        country?: string | null;
        rank?: number | null;
        record?: { w: number; l: number; t: number } | null;
      }
    > = {};
    // Baseline: alliance team.name is the team number (roster call may fail).
    for (const m of matches)
      for (const a of m.alliances)
        for (const x of a.teams ?? [])
          if (x.team.name) teamInfo[String(x.team.id)] = { number: x.team.name, name: null };
    for (const t of eventTeams) {
      teamInfo[String(t.id)] = { number: t.number, name: t.team_name ?? null, country: t.location?.country ?? null };
    }
    // This team's rank (+ V5 W/L/T) in its division — the single-team header
    // needs it even when the event screen was never opened on this device.
    const divisionId = matches.find((m) => m.division?.id)?.division?.id;
    if (divisionId && teamInfo[String(teamId)]) {
      const rankings = await getDivisionRankings(eventId, divisionId, age.rankings).catch(() => []);
      const r = rankings.find((x) => x.team.id === teamId);
      if (r) {
        teamInfo[String(teamId)].rank = r.rank;
        if (programCode === "V5RC") teamInfo[String(teamId)].record = { w: r.wins ?? 0, l: r.losses ?? 0, t: r.ties ?? 0 };
      }
    }
    const skills = summarizeSkills(eventSkills.filter((k) => k.team.id === teamId));
    // Queue / ETA for the next match — same rule as the coach monitor.
    const next = [...matches].sort(playOrder).find((m) => !matchStarted(m));
    let queue = null;
    if (next) {
      const all = event ? await getEventMatches(event, age.matches).catch(() => []) : [];
      if (all.length) queue = { matchId: next.id, ...queueFor(all, next) };
    }
    return NextResponse.json({ teamId, matches, teamInfo, skills, queue });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 502 },
    );
  }
}
