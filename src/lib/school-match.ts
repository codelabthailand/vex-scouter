import type { Match, Skill } from "@/lib/robotevents/schemas";

/*
 * Match helpers shared by the monitor server code and the UI (no server deps).
 */

/** Started on the field, or already has a score. */
export function matchStarted(m: Match): boolean {
  if (m.started || m.scored) return true;
  return m.alliances.some((a) => (a.score ?? 0) > 0);
}

export function isCoop(m: Match): boolean {
  if (m.alliances.length <= 1) return true;
  return m.alliances.every((a) => (a.teams?.length ?? 0) <= 1);
}

/**
 * RobotEvents round codes → label + bracket stage (play order). NOT numeric
 * order: 3 = QF, 4 = SF, 5 = F, 6 = Round of 16 (added later, so it got 6).
 */
export const ROUNDS: Record<number, { code: string; stage: number }> = {
  1: { code: "P", stage: 0 },
  2: { code: "Q", stage: 1 },
  6: { code: "R16", stage: 2 },
  3: { code: "QF", stage: 3 },
  4: { code: "SF", stage: 4 },
  5: { code: "F", stage: 5 },
  // VEX IQ teamwork finals (rank 1+2, 3+4 … one match each, best score wins).
  15: { code: "F", stage: 5 },
};
/** Play-order position of a round (unknown codes last). */
export const roundStage = (round: number) => ROUNDS[round]?.stage ?? 9;
/** Elimination = anything after qualifications. */
export const isElim = (m: Match) => roundStage(m.round) >= 2;

export function matchLabel(m: Match): string {
  const p = ROUNDS[m.round]?.code ?? `R${m.round}`;
  return m.round <= 2 || m.round === 15 ? `${p}${m.matchnum}` : `${p}${m.instance ?? 1}-${m.matchnum}`;
}

export type Side = {
  partners: number[];
  opponents: number[];
  ourColor: "red" | "blue" | null;
  ourScore: number | null;
  theirScore: number | null;
};

/** A match from our team's point of view. IQ: partner only. V5: partner + 2 opponents. */
export function sideOf(m: Match, teamId: number): Side {
  const ids = (a: Match["alliances"][number] | undefined) =>
    (a?.teams ?? []).filter((t) => !t.sitting).map((t) => t.team.id);
  if (isCoop(m)) {
    const score = m.alliances.find((a) => a.score != null)?.score ?? null;
    return {
      partners: m.alliances.flatMap(ids).filter((id) => id !== teamId),
      opponents: [],
      ourColor: null,
      ourScore: score,
      theirScore: null,
    };
  }
  const ours = m.alliances.find((a) => a.teams?.some((t) => t.team.id === teamId));
  const theirs = m.alliances.find((a) => a !== ours);
  const color = ours?.color === "red" || ours?.color === "blue" ? ours.color : null;
  return {
    partners: ids(ours).filter((id) => id !== teamId),
    opponents: ids(theirs),
    ourColor: color,
    ourScore: ours?.score ?? null,
    theirScore: theirs?.score ?? null,
  };
}

export function fmtTime(iso?: string | null, locale?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
}

export function fmtDay(iso?: string | null, locale?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
}

export function fmtRange(start?: string | null, end?: string | null, locale?: string): string {
  const a = fmtDay(start, locale);
  const b = fmtDay(end, locale);
  return end && a !== b ? `${a} – ${b}` : a;
}

/** "Tomorrow" for the next calendar day, else the short date. */
export function fmtRelDay(iso: string | null | undefined, now: number, t: { tomorrow: string }, locale?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  const tmr = new Date(now);
  tmr.setDate(tmr.getDate() + 1);
  return d.toDateString() === tmr.toDateString() ? t.tomorrow : fmtDay(iso, locale);
}

/** "in 12 min" / "now" / "12 min ago" via the page dictionary; null when > 1 day. */
export function fmtUntil(
  iso: string | null | undefined,
  now: number,
  t: {
    inMin: (m: number) => string;
    inHour: (h: number, m: number) => string;
    now: string;
    minAgo: (m: number) => string;
  },
): string | null {
  if (!iso) return null;
  const min = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (min < -1) return t.minAgo(-min);
  if (min <= 1) return t.now;
  if (min < 60) return t.inMin(min);
  const h = Math.floor(min / 60);
  return h < 24 ? t.inHour(h, min % 60) : null;
}

/** localStorage wrapper: per-viewer snapshot for an instant first paint. */
export function readLocal<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota / private mode — page still works without it
  }
}

/** One team's skills at an event: best driver/programming, attempts, rank. */
/** Skills attempts allowed per type (driver / programming) at an event. */
export const SKILLS_QUOTA = 3;

export type SkillsSummary = {
  driver: number | null;
  programming: number | null;
  total: number;
  attempts: number;
  /** Attempts used per type — each has its own quota (SKILLS_QUOTA). */
  driverAttempts: number;
  programmingAttempts: number;
  rank: number | null;
};

export function summarizeSkills(rows: Skill[]): SkillsSummary | null {
  if (!rows.length) return null;
  const best = (type: string) => {
    const r = rows.filter((x) => String(x.type).toLowerCase() === type);
    return r.length ? Math.max(...r.map((x) => x.score)) : null;
  };
  const driver = best("driver");
  const programming = best("programming");
  const ranks = rows.map((x) => x.rank).filter((x): x is number => x != null);
  const tries = (type: string) =>
    rows.filter((x) => String(x.type).toLowerCase() === type).reduce((n, x) => n + (x.attempts ?? 0), 0);
  const driverAttempts = tries("driver");
  const programmingAttempts = tries("programming");
  return {
    driver,
    programming,
    total: (driver ?? 0) + (programming ?? 0),
    attempts: driverAttempts + programmingAttempts,
    driverAttempts,
    programmingAttempts,
    rank: ranks.length ? Math.min(...ranks) : null,
  };
}

/** Round first (elimination matches often have no scheduled time), then time. */
export const playOrder = (a: Match, b: Match) =>
  roundStage(a.round) - roundStage(b.round) ||
  new Date(a.scheduled ?? a.started ?? 0).getTime() - new Date(b.scheduled ?? b.started ?? 0).getTime() ||
  (a.instance ?? 0) - (b.instance ?? 0) ||
  a.matchnum - b.matchnum;

/** Field delay in one division: last started match vs its scheduled time. */
export function divisionDelay(divisionMatches: Match[]): number | null {
  const last = divisionMatches
    .filter((m) => m.started)
    .sort((a, b) => new Date(a.started!).getTime() - new Date(b.started!).getTime())
    .at(-1);
  return last?.scheduled && last.started
    ? Math.round((new Date(last.started).getTime() - new Date(last.scheduled).getTime()) / 60_000)
    : null;
}

export type Queue = {
  ahead: number;
  eta: string | null;
  delayMin: number | null;
  /** The match the field is on now (last started in the division), e.g. "Q40". */
  nowLabel: string | null;
};

/**
 * THE queue/ETA rule (monitor cards + team dialog): matches still to start
 * between the one the field is on now and ours, and our scheduled time pushed
 * by the division's current delay. Earlier matches never stamped "started"
 * (no-shows) don't inflate the queue.
 */
export function queueFor(allMatches: Match[], next: Match): Queue {
  const div = allMatches.filter((m) => (m.division?.id ?? 0) === (next.division?.id ?? 0)).sort(playOrder);
  const idx = div.findIndex((m) => m.id === next.id);
  let cur = -1;
  div.forEach((m, i) => {
    if (i < idx && m.started) cur = i;
  });
  const ahead = idx < 0 ? 0 : div.slice(cur + 1, idx).filter((m) => !matchStarted(m)).length;
  const onField = div
    .filter((m) => m.started)
    .sort((a, b) => new Date(a.started!).getTime() - new Date(b.started!).getTime())
    .at(-1);
  const delayMin = divisionDelay(div);
  // Today's running delay only carries to matches later the same day — a
  // match tomorrow starts on its own schedule.
  const sameDay =
    !!next.scheduled && new Date(next.scheduled).toDateString() === new Date().toDateString();
  const eta = next.scheduled
    ? new Date(
        new Date(next.scheduled).getTime() + (sameDay ? Math.max(0, delayMin ?? 0) : 0) * 60_000,
      ).toISOString()
    : null;
  return { ahead, eta, delayMin, nowLabel: onField ? matchLabel(onField) : null };
}


/**
 * THE data-age policy (owner: reload by how old the data may get):
 * live event → seconds, upcoming → an hour, finished → a day.
 * Values in seconds, used for both the fetch cache and the server memo.
 */
export const DATA_AGE = {
  live: { matches: 30, rankings: 60, skills: 60, memo: 20 },
  upcoming: { matches: 3600, rankings: 3600, skills: 3600, memo: 600 },
  past: { matches: 86400, rankings: 86400, skills: 86400, memo: 86400 },
} as const;

export type Timing = keyof typeof DATA_AGE;

/** live (12 h before start → end of last day + 36 h), upcoming or past. */
export function timingOf(e: { start?: string | null; end?: string | null }, now = Date.now()): Timing {
  const H = 3600_000;
  const start = e.start ? new Date(e.start).getTime() : 0;
  const end = e.end ? new Date(e.end).getTime() : start;
  if (now < start - 12 * H) return "upcoming";
  if (now <= end + 36 * H) return "live";
  return "past";
}

/** Event rows with today's timing: live, next (soonest first), past (latest first). */
export function byTiming<E extends { event: { start: string | null; end: string | null }; timing: Timing }>(items: E[]): E[] {
  const order = { live: 0, upcoming: 1, past: 2 } as const;
  return items
    .map((e) => ({ ...e, timing: timingOf(e.event) }))
    .sort((a, b) => {
      if (a.timing !== b.timing) return order[a.timing] - order[b.timing];
      const ta = new Date(a.event.start ?? 0).getTime();
      const tb = new Date(b.event.start ?? 0).getTime();
      return a.timing === "past" ? tb - ta : ta - tb;
    });
}

/** "Excellence Award - High School (VRC/VEXU/VAIRC)" → drop the program list. */
export const awardTitle = (title: string) => title.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, " ").trim();

/** The one W-L-T format (chips, ranking table …): "3-0-0". */
export function fmtRecord(r: { w: number; l: number; t: number }): string {
  return `${r.w}-${r.l}-${r.t}`;
}

/** Width class for a rank column: fits the largest rank, no wasted space. */
export function rankColClass(maxRank: number): string {
  return maxRank >= 100 ? "w-7" : maxRank >= 10 ? "w-5" : "w-3";
}
