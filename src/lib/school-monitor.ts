import { getTeamEvents } from "@/lib/robotevents/events";
import { loadEventData, loadManyAwards } from "@/lib/event-cache";
import { cachedDoc } from "@/lib/doc-cache";
import { powerRatings, type PowerRating } from "@/lib/opr";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import { findCurrentSeason } from "@/lib/robotevents/season";
import { PROGRAMS, findProgram, type ProgramCode } from "@/lib/robotevents/programs";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import type { EventRef, Match, Skill } from "@/lib/robotevents/schemas";
import {
  DATA_AGE,
  divisionDelay,
  matchLabel,
  matchStarted,
  playOrder,
  queueFor,
  summarizeSkills,
  awardTitle,
  byTiming,
  timingOf,
} from "@/lib/school-match";
import {
  SCHOOL_PREFIXES,
  expandPrefix,
  type DivisionNow,
  type SchoolEventDetail,
  type SchoolEventInfo,
  type SchoolEventItem,
  type SchoolEventsResponse,
  type SchoolResultsResponse,
  type SchoolTeam,
  type TeamAtEvent,
  type RankRow,
  type SkillsRow,
  type AwardRow,
  type RosterRow,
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

const EVENTS_TTL = 10 * 60_000;
const MIN_FRESH = 15_000;

/* ───────────── small helpers ───────────── */

function memoize<T>(ttlOf: (data: T) => number) {
  const store = new Map<string, { at: number; data: T }>();
  const inflight = new Map<string, Promise<T>>();
  return async (key: string, fresh: boolean, build: () => Promise<T>): Promise<T> => {
    const hit = store.get(key);
    const age = hit ? Date.now() - hit.at : Infinity;
    // "fresh" (Refresh button / screen open) still can't rebuild more than once
    // per MIN_FRESH — many phones opening at once share one RobotEvents pass.
    if (hit && (age < MIN_FRESH || (!fresh && age < ttlOf(hit.data)))) return hit.data;
    const running = inflight.get(key);
    if (running) return running;
    const p = build()
      .then((data) => {
        store.set(key, { at: Date.now(), data });
        return data;
      })
      // RobotEvents limited/failed: serve the last good copy instead of a 502.
      .catch((err) => {
        if (hit) return hit.data;
        throw err;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };
}

const eventsMemo = memoize<SchoolEventsResponse>(() => EVENTS_TTL);
/** Last good match list per event (fallback when a matches call fails). */
const lastMatches = new Map<number, Match[]>();
/** Last full roster per event (fallback when a roster call fails). */
const lastNames = new Map<number, SchoolEventDetail["teamNames"]>();
// Detail memo age follows the event: live seconds, upcoming/past much longer.
const detailMemo = memoize<SchoolEventDetail>((d) => DATA_AGE[d.timing].memo * 1000);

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

/** CodeLab's teams. Kept in Supabase 6 h (new registrations appear slowly). */
export async function loadRoster(): Promise<SchoolTeam[]> {
  const { data } = await cachedDoc({
    key: "roster",
    ttl: () => 6 * 3600,
    complete: (d: SchoolTeam[]) => d.length > 0,
    build: askRoster,
  });
  return data;
}

async function askRoster(): Promise<SchoolTeam[]> {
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

/** Kept in Supabase (lib/doc-cache): the list costs one RobotEvents call per team. */
export function getSchoolEvents(fresh = false): Promise<SchoolEventsResponse> {
  return eventsMemo("all", fresh, async () => {
    const { data } = await cachedDoc({
      key: "school-events",
      fresh,
      ttl: () => 3600,
      complete: (d: SchoolEventsResponse) => !d.missing && d.events.length > 0,
      build: buildSchoolEvents,
    });
    return { ...data, events: byTiming(data.events) };
  });
}

async function buildSchoolEvents(): Promise<SchoolEventsResponse> {
  const active = (await loadRoster()).filter((t) => t.registered);
  const seasonByProgram = new Map<ProgramCode, number>();
  for (const p of new Set(active.map((t) => t.program))) {
    seasonByProgram.set(p, (await findCurrentSeason(findProgram(p)!.id)).id);
  }

  let missing = 0;
  const byEvent = new Map<number, SchoolEventItem>();
  await mapWithConcurrency(active, 4, async (t) => {
    const seasonId = seasonByProgram.get(t.program)!;
    // A read that fails (rate limit / timeout) falls back to the
    // cached list — never drop a team from its event because of a blip.
    const events = await getTeamEvents(t.id, seasonId, 0)
      .catch(() => getTeamEvents(t.id, seasonId))
      .catch(() => {
        missing++;
        return [] as EventRef[];
      });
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

  const events = [...byEvent.values()].map((it) => ({
    ...it,
    teams: it.teams.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true })),
  }));
  return { generatedAt: Date.now(), events, missing };
}

/* ───────────── results of the season ───────────── */

/** Every event our teams have played, with the awards they won there. */
export async function getSchoolResults(): Promise<SchoolResultsResponse> {
  const { events, missing } = await getSchoolEvents();
  const played = events.filter((e) => e.timing !== "upcoming");
  const awards = await loadManyAwards(played.map((e) => e.event));
  let partial = !!missing;
  const results = played.map((e) => {
    const list = awards.get(e.event.id);
    if (!list) partial = true;
    const ours = new Set(e.teams.map((x) => x.id));
    return {
      ...e,
      awards: [...(list ?? [])]
        .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
        .map((a) => ({ id: a.id, title: awardTitle(a.title), teamIds: (a.teamWinners ?? []).map((w) => w.team.id).filter((id) => ours.has(id)) }))
        .filter((a) => a.teamIds.length),
    };
  });
  // Latest first, also when one is being played.
  results.sort((a, b) => new Date(b.event.start ?? 0).getTime() - new Date(a.event.start ?? 0).getTime());
  return { generatedAt: Date.now(), events: results, partial };
}

/* ───────────── step 2: one event ───────────── */

/**
 * One event, live. Tracks our school's teams there — or, with `track`
 * (team numbers), exactly those teams: the same monitor works for any team.
 */
export function getSchoolEvent(
  eventId: number,
  fresh = false,
  track: string[] = [],
): Promise<SchoolEventDetail> {
  const tracked = [...new Set(track.map((n) => n.trim().toUpperCase()).filter(Boolean))].sort();
  return detailMemo(`${eventId}:${tracked.join(",")}`, fresh, async () => {
    const list = await getSchoolEvents();
    const item = list.events.find((e) => e.event.id === eventId);
    if (!item && !tracked.length) throw new Error("None of our teams is entered in this event");

    // One Supabase read for every part (lib/event-cache); stale parts refresh in the background.
    const { event, matches, rankings, teams: eventTeams, skills, awards } = await loadEventData(eventId, { fresh });
    const program: ProgramCode =
      item?.program ?? (PROGRAMS.find((p) => p.id === event.program?.id)?.code as ProgramCode) ?? "V5RC";
    const def = findProgram(program)!;
    const season = await findCurrentSeason(def.id);
    const timing = timingOf(event);
    // A failed/limited fetch returns [] — never wipe a schedule we already had.
    if (matches.length) lastMatches.set(eventId, matches);
    else if (lastMatches.has(eventId)) matches.push(...lastMatches.get(eventId)!);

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
      const delayMin = divisionDelay(arr);
      return {
        id: d.id,
        name: d.name,
        current: last ? { label: matchLabel(last), field: last.field ?? null, started: last.started! } : null,
        delayMin,
        total: arr.length,
        done: arr.filter(matchStarted).length,
      };
    });

    // Who we follow: the tracked numbers (any team at the event) or our school.
    const followed: SchoolTeam[] = tracked.length
      ? eventTeams
          .filter((t) => tracked.includes(t.number.toUpperCase()))
          .map((t) => ({
            id: t.id,
            number: t.number,
            teamName: t.team_name ?? null,
            organization: t.organization?.trim() ?? null,
            grade: t.grade ?? null,
            country: t.location?.country ?? null,
            registered: true,
            program,
          }))
      : (item?.teams ?? []);
    const teams: TeamAtEvent[] = followed.map((team) => {
      const mine = matches
        .filter((m) => m.alliances.some((a) => a.teams?.some((x) => x.team.id === team.id)))
        .sort(playOrder);
      const divisionId = mine[0]?.division?.id ?? null;
      const next = mine.find((m) => !matchStarted(m));
      const q = next ? queueFor(matches, next) : null;
      const ahead = q?.ahead ?? null;
      const eta = q?.eta ?? null;
      const nowLabel = q?.nowLabel ?? null;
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
        nowLabel,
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
    // V5 W/L/T per team (IQ teamwork has no win/loss).
    const recordById = new Map(
      program === "V5RC"
        ? rankings.map((r) => [r.team.id, { w: r.wins ?? 0, l: r.losses ?? 0, t: r.ties ?? 0 }])
        : [],
    );
    const avgById = new Map(
      program === "VIQRC" ? rankings.map((r) => [r.team.id, r.average_points ?? null] as const) : [],
    );
    for (const t of eventTeams) {
      teamNames[String(t.id)] = {
        avg: avgById.get(t.id) ?? null,
        org: t.organization ?? null,
        number: t.number,
        name: t.team_name ?? null,
        country: t.location?.country ?? null,
        rank: rankById.get(t.id) ?? null,
        record: recordById.get(t.id) ?? null,
      };
    }
    if (eventTeams.length) lastNames.set(eventId, teamNames);
    else
      for (const [id, ref] of Object.entries(teamNames)) {
        ref.rank ??= rankById.get(Number(id)) ?? null;
        ref.record ??= recordById.get(Number(id)) ?? null;
        ref.avg ??= avgById.get(Number(id)) ?? null;
      }

    // Full standings for the Rankings / Skills tabs.
    // Qualification matches per team: played (started) / scheduled.
    const qual = new Map<number, { played: number; total: number }>();
    for (const m of matches) {
      if (m.round !== 2) continue;
      for (const a of m.alliances)
        for (const x of a.teams ?? []) {
          const c = qual.get(x.team.id) ?? { played: 0, total: 0 };
          c.total++;
          if (matchStarted(m)) c.played++;
          qual.set(x.team.id, c);
        }
    }
    // OPR / DPR / CCWM per division (one regression per division) — V5 only.
    // IQ: two teams share one score and each plays ~6 matches, so splitting the
    // score per team is unstable (owner caught 3883V avg 201 → "OPR" 55).
    const power = new Map<number, PowerRating>();
    if (program !== "VIQRC")
      for (const arr of byDivision.values()) for (const [id, p] of powerRatings(arr, false)) power.set(id, p);
    const rankRows: RankRow[] = rankings
      .map((r) => ({
        opr: power.get(r.team.id)?.opr ?? null,
        dpr: power.get(r.team.id)?.dpr ?? null,
        ccwm: power.get(r.team.id)?.ccwm ?? null,
        played: qual.get(r.team.id)?.played ?? 0,
        total: qual.get(r.team.id)?.total ?? 0,
        teamId: r.team.id,
        divisionId: r.division?.id ?? null,
        rank: r.rank,
        wins: r.wins ?? 0,
        losses: r.losses ?? 0,
        ties: r.ties ?? 0,
        wp: r.wp ?? null,
        ap: r.ap ?? null,
        sp: r.sp ?? null,
        avgPoints: r.average_points ?? null,
      }))
      .sort((a, b) => (a.divisionId ?? 0) - (b.divisionId ?? 0) || a.rank - b.rank);
    const byTeam = new Map<number, Skill[]>();
    for (const k of skills) {
      const arr = byTeam.get(k.team.id) ?? [];
      arr.push(k);
      byTeam.set(k.team.id, arr);
    }
    const skillsTable: SkillsRow[] = [...byTeam.entries()]
      .map(([teamId, rows]) => ({ teamId, ...summarizeSkills(rows)! }))
      .sort((a, b) => b.total - a.total || (a.rank ?? 999) - (b.rank ?? 999))
      .map((r, i) => ({
        teamId: r.teamId,
        rank: r.rank ?? i + 1,
        total: r.total,
        driver: r.driver,
        programming: r.programming,
        attempts: r.attempts,
        driverAttempts: r.driverAttempts,
        programmingAttempts: r.programmingAttempts,
      }));

    // Matches tab: only the fields it draws (the full objects are ~3× larger).
    const allMatches: Match[] = [...matches].sort(playOrder).map((m) => ({
      id: m.id,
      division: m.division ? { id: m.division.id, name: m.division.name } : null,
      round: m.round,
      instance: m.instance,
      matchnum: m.matchnum,
      scheduled: m.scheduled ?? null,
      started: m.started ?? null,
      scored: m.scored,
      field: m.field ?? null,
      name: m.name ?? null,
      alliances: m.alliances.map((a) => ({
        color: a.color,
        score: a.score,
        teams: (a.teams ?? []).map((x) => ({ team: { id: x.team.id, name: x.team.name } })),
      })),
    }));
    const roster: RosterRow[] = eventTeams.map((t) => ({
      teamId: t.id,
      organization: t.organization ?? null,
      city: t.location?.city ?? null,
      grade: t.grade ?? null,
    }));
    const awardRows: AwardRow[] = [...awards]
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
      .map((a) => ({
        id: a.id,
        title: awardTitle(a.title),
        teamIds: (a.teamWinners ?? []).map((w) => w.team.id),
        people: a.individualWinners ?? [],
        qualifies: a.qualifications ?? [],
      }));

    return {
      generatedAt: Date.now(),
      rankings: rankRows,
      skillsTable,
      allMatches,
      roster,
      awards: awardRows,
      event: toInfo(event),
      program,
      seasonId: season.id,
      timing,
      divisions,
      teams,
      teamNames,
    };
  });
}
