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
// Per-instance memo of finished responses (same idea as the event screen's
// memoize): warm repeat opens skip every RobotEvents/Data Cache round trip.
const memo = new Map<string, { at: number; ttlMs: number; body: unknown }>();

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

  const key = `${eventId}:${programCode}:${teamIdParam ?? teamNumber ?? ""}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < hit.ttlMs) {
    return NextResponse.json(hit.body, { headers: { "Server-Timing": "memo;desc=hit" } });
  }
  // Server-Timing: which step is slow on production (visible in devtools/curl).
  const t0 = Date.now();
  const marks: string[] = [];
  const mark = (name: string, from: number) => marks.push(`${name};dur=${Date.now() - from}`);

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
    mark("lookup", t0);
    const t1 = Date.now();
    const event = await getEvent(eventId).catch(() => null);
    mark("event", t1);
    const t2 = Date.now();
    const age = DATA_AGE[event ? timingOf(event) : "live"];
    const [matches, eventTeams, eventSkills] = await Promise.all([
      getTeamMatchesAtEvent(eventId, teamId, age.matches),
      getEventTeams(eventId).catch(() => []),
      getEventSkills(eventId, age.skills).catch(() => []),
    ]);
    mark("core", t2);
    const t3 = Date.now();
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
    // Rank (+ V5 W/L/T) of every team in this team's division — the header
    // and match chips need it even when the event screen was never opened.
    const divisionId = matches.find((m) => m.division?.id)?.division?.id;
    if (divisionId) {
      const rankings = await getDivisionRankings(eventId, divisionId, age.rankings).catch(() => []);
      for (const r of rankings) {
        const ref = teamInfo[String(r.team.id)];
        if (!ref) continue;
        ref.rank = r.rank;
        if (programCode === "V5RC") ref.record = { w: r.wins ?? 0, l: r.losses ?? 0, t: r.ties ?? 0 };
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
    mark("ranks+queue", t3);
    mark("total", t0);
    const body = { teamId, matches, teamInfo, skills, queue };
    memo.set(key, { at: Date.now(), ttlMs: (event ? DATA_AGE[timingOf(event)] : DATA_AGE.live).memo * 1000, body });
    return NextResponse.json(body, { headers: { "Server-Timing": marks.join(", ") } });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message },
      { status: 502 },
    );
  }
}
