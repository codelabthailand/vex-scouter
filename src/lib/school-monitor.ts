import {
  getDivisionRankings,
  getEvent,
  getEventMatches,
  getEventSkills,
  getEventTeams,
  getTeamEvents,
} from "@/lib/robotevents/events";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import { findCurrentSeason } from "@/lib/robotevents/season";
import { findProgram, type ProgramCode } from "@/lib/robotevents/programs";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import type { EventRef, Match, Ranking, Skill } from "@/lib/robotevents/schemas";
import { matchLabel, matchStarted, summarizeSkills } from "@/lib/school-match";
import {
  SCHOOL_PREFIXES,
  expandPrefix,
  type DivisionNow,
  type EventTiming,
  type SchoolEventDetail,
  type SchoolEventInfo,
  type SchoolEventItem,
  type SchoolEventsResponse,
  type SchoolTeam,
  type TeamAtEvent,
} from "@/lib/school";

/*
 * Coach monitor, server side. Two steps, both bulk:
 *   getSchoolEvents()      roster + each team's season events → event list
 *   getSchoolEvent(id)     one event: ALL division matches (1 call/division),
 *                          rankings (1/division), team names (1) → our teams
 *                          with next/last match, queue position and ETA.
 * RobotEvents allows ≈85 calls/min, so nothing here is per-match.
 * `fresh` bypasses the in-memory memo and the fetch data cache.
 */

const HOUR = 60 * 60 * 1000;
const EVENTS_TTL = 10 * 60_000;
const DETAIL_TTL = 20_000;

/* ───────────── small helpers ───────────── */

function memoize<T>(ttl: number) {
  const store = new Map<string, { at: number; data: T }>();
  const inflight = new Map<string, Promise<T>>();
  return async (key: string, fresh: boolean, build: () => Promise<T>): Promise<T> => {
    const hit = store.get(key);
    if (!fresh && hit && Date.now() - hit.at < ttl) return hit.data;
    const running = inflight.get(key);
    if (running) return running;
    const p = build()
      .then((data) => {
        store.set(key, { at: Date.now(), data });
        return data;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };
}

const eventsMemo = memoize<SchoolEventsResponse>(EVENTS_TTL);
/** Last full roster per event (fallback when a roster call fails). */
const lastNames = new Map<number, SchoolEventDetail["teamNames"]>();
const detailMemo = memoize<SchoolEventDetail>(DETAIL_TTL);

// "Live" window: 12 h before start → end of the last day (+36 h, any timezone).
function timingOf(e: { start?: string | null; end?: string | null }, now = Date.now()): EventTiming {
  const start = e.start ? new Date(e.start).getTime() : 0;
  const end = e.end ? new Date(e.end).getTime() : start;
  if (now < start - 12 * HOUR) return "upcoming";
  if (now <= end + 36 * HOUR) return "live";
  return "past";
}

function toInfo(e: EventRef): SchoolEventInfo {
  return {
    id: e.id,
    name: e.name,
    start: e.start ?? null,
    end: e.end ?? null,
    city: e.location?.city ?? null,
    country: e.location?.country ?? null,
  };
}

const playOrder = (a: Match, b: Match) =>
  new Date(a.scheduled ?? 0).getTime() - new Date(b.scheduled ?? 0).getTime() ||
  a.round - b.round ||
  (a.instance ?? 0) - (b.instance ?? 0) ||
  a.matchnum - b.matchnum;

async function loadRoster(): Promise<SchoolTeam[]> {
  const lists = await Promise.all(
    SCHOOL_PREFIXES.map(async ({ program, prefixes }) => {
      const def = findProgram(program)!;
      const teams = await lookupTeamsByNumbers(prefixes.flatMap(expandPrefix), def.id);
      return teams.map<SchoolTeam>((t) => ({
        id: t.id,
        number: t.number,
        teamName: t.team_name ?? null,
        organization: t.organization?.trim() ?? null,
        grade: t.grade ?? null,
        country: t.location?.country ?? null,
        registered: t.registered ?? false,
        program,
      }));
    }),
  );
  return lists
    .flat()
    .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
}

/* ───────────── step 1: event list ───────────── */

export function getSchoolEvents(fresh = false): Promise<SchoolEventsResponse> {
  return eventsMemo("all", fresh, async () => {
    const active = (await loadRoster()).filter((t) => t.registered);
    const seasonByProgram = new Map<ProgramCode, number>();
    for (const p of new Set(active.map((t) => t.program))) {
      seasonByProgram.set(p, (await findCurrentSeason(findProgram(p)!.id)).id);
    }

    const byEvent = new Map<number, SchoolEventItem>();
    await mapWithConcurrency(active, 4, async (t) => {
      const seasonId = seasonByProgram.get(t.program)!;
      // A fresh read that fails (rate limit / timeout) falls back to the
      // cached list — never drop a team from its event because of a blip.
      const events = await getTeamEvents(t.id, seasonId, fresh ? 0 : 60 * 60)
        .catch(() => getTeamEvents(t.id, seasonId))
        .catch(() => [] as EventRef[]);
      for (const e of events) {
        const item = byEvent.get(e.id) ?? {
          event: toInfo(e),
          program: t.program,
          timing: timingOf(e),
          teams: [],
        };
        item.teams.push(t);
        byEvent.set(e.id, item);
      }
    });

    const rank = { live: 0, upcoming: 1, past: 2 } as const;
    const events = [...byEvent.values()]
      .map((it) => ({
        ...it,
        teams: it.teams.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true })),
      }))
      .sort((a, b) => {
        if (a.timing !== b.timing) return rank[a.timing] - rank[b.timing];
        const ta = new Date(a.event.start ?? 0).getTime();
        const tb = new Date(b.event.start ?? 0).getTime();
        return a.timing === "past" ? tb - ta : ta - tb; // past: newest first
      });
    return { generatedAt: Date.now(), events };
  });
}

/* ───────────── step 2: one event ───────────── */

export function getSchoolEvent(eventId: number, fresh = false): Promise<SchoolEventDetail> {
  return detailMemo(String(eventId), fresh, async () => {
    const list = await getSchoolEvents();
    const item = list.events.find((e) => e.event.id === eventId);
    if (!item) throw new Error("None of our teams is entered in this event");

    const def = findProgram(item.program)!;
    const [event, season] = await Promise.all([getEvent(eventId), findCurrentSeason(def.id)]);
    const [matches, rankingLists, eventTeams, skills] = await Promise.all([
      getEventMatches(event, fresh ? 0 : 30),
      Promise.all(
        (event.divisions ?? []).map((d) =>
          getDivisionRankings(event.id, d.id).catch(() => [] as Ranking[]),
        ),
      ),
      getEventTeams(event.id).catch(() => []),
      getEventSkills(event.id).catch(() => [] as Skill[]),
    ]);
    const rankings = rankingLists.flat();

    // Field status per division.
    const byDivision = new Map<number, Match[]>();
    for (const m of matches) {
      const id = m.division?.id ?? 0;
      const arr = byDivision.get(id) ?? [];
      arr.push(m);
      byDivision.set(id, arr);
    }
    for (const arr of byDivision.values()) arr.sort(playOrder);

    const divisions: DivisionNow[] = (event.divisions ?? []).map((d) => {
      const arr = byDivision.get(d.id) ?? [];
      const started = arr.filter((m) => m.started);
      const last = started.sort(
        (a, b) => new Date(a.started!).getTime() - new Date(b.started!).getTime(),
      ).at(-1);
      const delayMin =
        last?.scheduled && last.started
          ? Math.round((new Date(last.started).getTime() - new Date(last.scheduled).getTime()) / 60_000)
          : null;
      return {
        id: d.id,
        name: d.name,
        current: last ? { label: matchLabel(last), field: last.field ?? null, started: last.started! } : null,
        delayMin,
        total: arr.length,
        done: arr.filter(matchStarted).length,
      };
    });

    const teams: TeamAtEvent[] = item.teams.map((team) => {
      const mine = matches
        .filter((m) => m.alliances.some((a) => a.teams?.some((x) => x.team.id === team.id)))
        .sort(playOrder);
      const divisionId = mine[0]?.division?.id ?? null;
      const next = mine.find((m) => !matchStarted(m));
      let ahead: number | null = null;
      let eta: string | null = null;
      if (next) {
        // Count from the match the field is on now — earlier matches that
        // never got a "started" stamp (no-shows) must not inflate the queue.
        const div = byDivision.get(next.division?.id ?? 0) ?? [];
        const idx = div.indexOf(next);
        let cur = -1;
        div.forEach((m, i) => {
          if (i < idx && m.started) cur = i;
        });
        ahead = div.slice(cur + 1, idx).filter((m) => !matchStarted(m)).length;
        const delay = divisions.find((d) => d.id === next.division?.id)?.delayMin ?? 0;
        if (next.scheduled) {
          eta = new Date(new Date(next.scheduled).getTime() + Math.max(0, delay) * 60_000).toISOString();
        }
      }
      const r = rankings.find((x) => x.team.id === team.id);
      return {
        team,
        divisionId,
        rank: r
          ? {
              rank: r.rank,
              wins: r.wins ?? null,
              losses: r.losses ?? null,
              ties: r.ties ?? null,
              avgPoints: r.average_points ?? null,
            }
          : null,
        matches: mine,
        ahead,
        eta,
        skills: summarizeSkills(skills.filter((k) => k.team.id === team.id)),
      };
    });

    // Baseline from the matches themselves (alliance team.name = team number),
    // then the last good roster, then this fetch — a failed roster call
    // (rate limit) must never turn chips into raw ids.
    const teamNames: SchoolEventDetail["teamNames"] = {};
    for (const m of matches)
      for (const a of m.alliances)
        for (const x of a.teams ?? [])
          if (x.team.name) teamNames[String(x.team.id)] = { number: x.team.name };
    Object.assign(teamNames, lastNames.get(eventId) ?? {});
    const rankById = new Map(rankings.map((r) => [r.team.id, r.rank]));
    for (const t of eventTeams) {
      teamNames[String(t.id)] = {
        number: t.number,
        name: t.team_name ?? null,
        country: t.location?.country ?? null,
        rank: rankById.get(t.id) ?? null,
      };
    }
    if (eventTeams.length) lastNames.set(eventId, teamNames);
    else for (const [id, ref] of Object.entries(teamNames)) ref.rank ??= rankById.get(Number(id)) ?? null;

    return {
      generatedAt: Date.now(),
      event: toInfo(event),
      program: item.program,
      seasonId: season.id,
      timing: timingOf(event),
      divisions,
      teams,
      teamNames,
    };
  });
}
