import { NextResponse } from "next/server";
import {
  getEventTeams,
  getTeamEvents,
  getTeamMatchesAtEvent,
} from "@/lib/robotevents/events";
import { getTeamRankings } from "@/lib/robotevents/rankings";
import { findCurrentSeason } from "@/lib/robotevents/season";
import { findProgram } from "@/lib/robotevents/programs";
import type { EventRef, Match } from "@/lib/robotevents/schemas";

const HOUR = 60 * 60 * 1000;

export type MonitorStatus = "live" | "upcoming" | "recent" | "idle";

export type MonitorTeam = {
  status: MonitorStatus;
  seasonId: number;
  event: {
    id: number;
    name: string;
    start: string | null;
    end: string | null;
    city: string | null;
    country: string | null;
  } | null;
  /** Event after the focus one (shown when the focus event is live/recent). */
  nextEvent: { id: number; name: string; start: string | null } | null;
  rank: {
    rank: number;
    wins: number | null;
    losses: number | null;
    ties: number | null;
    avgPoints: number | null;
  } | null;
  matches: Match[];
  /** id → team number/name for everyone at the focus event. */
  teamNames: Record<string, { number: string; name: string | null }>;
};

// "Live" window around an event: from 12 h before its start to the end of its
// last day (+36 h covers the last day in any timezone).
function eventWindow(e: EventRef): { from: number; to: number } {
  const start = e.start ? new Date(e.start).getTime() : 0;
  const end = e.end ? new Date(e.end).getTime() : start;
  return { from: start - 12 * HOUR, to: end + 36 * HOUR };
}

function toRef(e: EventRef) {
  return {
    id: e.id,
    name: e.name,
    start: e.start ?? null,
    end: e.end ?? null,
    city: e.location?.city ?? null,
    country: e.location?.country ?? null,
  };
}

/**
 * GET /api/school/monitor?teamId=184757&program=VIQRC
 * Coach monitor for one team: which event it's at (live / next / just ended),
 * its rank there, and every match (the client works out next + last).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const teamId = Number(url.searchParams.get("teamId"));
  const programDef = findProgram(url.searchParams.get("program") ?? "") ?? null;
  if (!Number.isFinite(teamId) || !programDef) {
    return NextResponse.json({ error: "missing teamId/program" }, { status: 400 });
  }

  try {
    const season = await findCurrentSeason(programDef.id);
    const events = (await getTeamEvents(teamId, season.id)).sort(
      (a, b) =>
        new Date(a.start ?? 0).getTime() - new Date(b.start ?? 0).getTime(),
    );
    const now = Date.now();

    let status: MonitorStatus = "idle";
    let focus: EventRef | null =
      events.find((e) => {
        const w = eventWindow(e);
        return now >= w.from && now <= w.to;
      }) ?? null;
    if (focus) status = "live";
    else {
      // Just finished (≤3 days ago) beats an upcoming one — results still matter.
      const recent = [...events]
        .reverse()
        .find((e) => {
          const w = eventWindow(e);
          return w.to < now && now - w.to <= 3 * 24 * HOUR;
        });
      const upcoming = events.find((e) => eventWindow(e).from > now);
      if (recent) {
        focus = recent;
        status = "recent";
      } else if (upcoming) {
        focus = upcoming;
        status = "upcoming";
      }
    }

    const after = focus
      ? events.find(
          (e) =>
            e.id !== focus!.id &&
            new Date(e.start ?? 0).getTime() > new Date(focus!.start ?? 0).getTime(),
        )
      : null;

    let matches: Match[] = [];
    let rank: MonitorTeam["rank"] = null;
    const teamNames: MonitorTeam["teamNames"] = {};

    if (focus && (status === "live" || status === "recent")) {
      const [m, rankings, eventTeams] = await Promise.all([
        getTeamMatchesAtEvent(focus.id, teamId).catch(() => [] as Match[]),
        getTeamRankings(teamId, season.id).catch(() => []),
        getEventTeams(focus.id).catch(() => []),
      ]);
      matches = m.sort(
        (a, b) =>
          new Date(a.scheduled ?? 0).getTime() -
            new Date(b.scheduled ?? 0).getTime() ||
          a.round - b.round ||
          (a.instance ?? 0) - (b.instance ?? 0) ||
          a.matchnum - b.matchnum,
      );
      const r = rankings.find((x) => x.event?.id === focus!.id);
      if (r) {
        rank = {
          rank: r.rank,
          wins: r.wins ?? null,
          losses: r.losses ?? null,
          ties: r.ties ?? null,
          avgPoints: r.average_points ?? null,
        };
      }
      for (const t of eventTeams) {
        teamNames[String(t.id)] = { number: t.number, name: t.team_name ?? null };
      }
    }

    const body: MonitorTeam = {
      status,
      seasonId: season.id,
      event: focus ? toRef(focus) : null,
      nextEvent: after
        ? { id: after.id, name: after.name, start: after.start ?? null }
        : null,
      rank,
      matches,
      teamNames,
    };
    return NextResponse.json(body);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
