import { cachedDoc } from "@/lib/doc-cache";
import { getTeamAwards } from "@/lib/robotevents/awards";
import { getTeamEvents } from "@/lib/robotevents/events";
import { findProgram, type ProgramCode } from "@/lib/robotevents/programs";
import { getTeamRankings } from "@/lib/robotevents/rankings";
import { findCurrentSeason } from "@/lib/robotevents/season";
import { getTeamSkills } from "@/lib/robotevents/skills";
import { lookupTeamsByNumbers } from "@/lib/robotevents/teams";
import { timingOf } from "@/lib/school-match";

/*
 * One team's season (tab "ทั้งซีซั่น"): every event with rank, skills and
 * awards + the season's best numbers. Kept in Supabase (lib/doc-cache).
 */

/** A part RobotEvents refused (rate limit) is null = "unknown", never "0". */
const part = <T,>(load: () => Promise<T>): Promise<T | null> => load().catch(() => null);

export class TeamNotFound extends Error {}

const HOUR = 3600;
/** 5 min while the team plays; else 6 h, but never past the start of its next event. */
function ttl(data: { events: { event: { start: string | null; end: string | null } }[] }): number {
  let sec = 6 * HOUR;
  for (const { event } of data.events) {
    const timing = timingOf(event);
    if (timing === "live") return 300;
    if (timing === "upcoming" && event.start)
      sec = Math.min(sec, (new Date(event.start).getTime() - Date.now()) / 1000 - 12 * HOUR);
  }
  return Math.max(sec, 60);
}

export const seasonKey = (number: string, program: string, seasonId: number) => `season:${number}:${program}:${seasonId}`;

async function build(number: string, programId: number, program: string, season: { id: number; name: string }) {
  const team = (await lookupTeamsByNumbers([number], programId))[0];
  if (!team) throw new TeamNotFound(`Team ${number} not found in ${program}`);

  // 0 = past Next's own cache: the stored row IS the cache.
  const [awardsPart, events, rankingsPart, skillsPart] = await Promise.all([
    part(() => getTeamAwards(team.id, season.id, 0)),
    // No event list = no page: an error says so, an empty list would lie.
    getTeamEvents(team.id, season.id, 0),
    part(() => getTeamRankings(team.id, season.id, 0)),
    part(() => getTeamSkills(team.id, season.id, 0)),
  ]);

  const awards = awardsPart ?? [];
  const rankings = rankingsPart ?? [];
  const skills = skillsPart ?? [];

  // Group awards by event.
  const awardsByEvent = new Map<number, typeof awards>();
  for (const a of awards) {
    if (!a.event?.id) continue;
    const arr = awardsByEvent.get(a.event.id) ?? [];
    arr.push(a);
    awardsByEvent.set(a.event.id, arr);
  }

  // Build per-event summary.
  const eventSummaries = events
    .sort((a, b) => {
      const aT = a.start ? new Date(a.start).getTime() : 0;
      const bT = b.start ? new Date(b.start).getTime() : 0;
      return bT - aT;
    })
    .map((e) => {
      const rank = rankings.find((r) => r.event?.id === e.id);
      const eventSkills = skills.filter((s) => s.event?.id === e.id);
      const bestProg = eventSkills
        .filter((s) => String(s.type).toLowerCase() === "programming")
        .reduce((m, s) => Math.max(m, s.score), 0);
      const bestDriver = eventSkills
        .filter((s) => String(s.type).toLowerCase() === "driver")
        .reduce((m, s) => Math.max(m, s.score), 0);

      return {
        event: {
          id: e.id,
          name: e.name,
          start: e.start ?? null,
          end: e.end ?? null,
          city: e.location?.city ?? null,
          country: e.location?.country ?? null,
        },
        rank: rank?.rank ?? null,
        wins: rank?.wins ?? null,
        losses: rank?.losses ?? null,
        ties: rank?.ties ?? null,
        progScore: bestProg || null,
        driverScore: bestDriver || null,
        skillsScore: bestProg + bestDriver || null,
        awards: awardsByEvent.get(e.id) ?? [],
      };
    });

  // Season totals.
  const bestProg = skills
    .filter((s) => String(s.type).toLowerCase() === "programming")
    .reduce((m, s) => Math.max(m, s.score), 0);
  const bestDriver = skills
    .filter((s) => String(s.type).toLowerCase() === "driver")
    .reduce((m, s) => Math.max(m, s.score), 0);

  return {
    team,
    season,
    partial: !awardsPart || !rankingsPart || !skillsPart,
    totalAwards: awardsPart ? awards.length : null,
    totalEvents: events.length,
    bestSkillsScore: bestProg + bestDriver || null,
    bestProg: bestProg || null,
    bestDriver: bestDriver || null,
    bestEventRank: rankings.length
      ? Math.min(...rankings.map((r) => r.rank))
      : null,
    events: eventSummaries,
  };
}

export async function loadTeamSeason(number: string, program: string, opts: { seasonId?: number; fresh?: boolean } = {}) {
  const def = findProgram(program) ?? findProgram("V5RC")!;
  const season = opts.seasonId ? { id: opts.seasonId, name: `Season ${opts.seasonId}` } : await findCurrentSeason(def.id);
  return cachedDoc({
    key: seasonKey(number, def.code as ProgramCode, season.id),
    fresh: opts.fresh,
    ttl,
    complete: (d) => !d.partial,
    build: () => build(number, def.id, def.code, season),
  });
}
