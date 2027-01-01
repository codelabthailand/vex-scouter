import type { ProgramCode } from "@/lib/robotevents/programs";
import type { Match } from "@/lib/robotevents/schemas";

/**
 * Our school's team numbers — one place to edit. A prefix covers every
 * lettered team under it (2989 → 2989A … 2989Z).
 */
export const SCHOOL_NAME = "CodeLab";

export const SCHOOL_PREFIXES: { program: ProgramCode; prefixes: string[] }[] = [
  { program: "VIQRC", prefixes: ["2999", "3883"] }, // 3883 = Codelab MT branch
  { program: "V5RC", prefixes: ["2989"] },
];

/** Monitor tabs, in order. Logos copied from codelab-school-supa/public/vex. */
export const SCHOOL_PROGRAMS: { program: ProgramCode; label: string; logo: string }[] = [
  { program: "VIQRC", label: "VEX IQ", logo: "/logos/vex-iq.svg" },
  { program: "V5RC", label: "VEX V5", logo: "/logos/vex-v5.svg" },
];

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function expandPrefix(prefix: string): string[] {
  return LETTERS.map((l) => `${prefix}${l}`);
}

export type SchoolTeam = {
  id: number;
  number: string;
  teamName: string | null;
  organization: string | null;
  grade: string | null;
  country: string | null;
  registered: boolean;
  program: ProgramCode;
};

export type EventTiming = "live" | "upcoming" | "past";

export type SchoolEventInfo = {
  id: number;
  name: string;
  start: string | null;
  end: string | null;
  city: string | null;
  country: string | null;
};

/** Step 1 — events our teams are entered in. */
export type SchoolEventItem = {
  event: SchoolEventInfo;
  program: ProgramCode;
  timing: EventTiming;
  teams: SchoolTeam[];
};

/** One event where our teams won something (the results page). */
export type SchoolResult = SchoolEventItem & { awards: { id: number; title: string; teamIds: number[] }[] };
export type SchoolResultsResponse = {
  generatedAt: number;
  /** Events already played (or being played) by our teams, with or without awards. */
  events: SchoolResult[];
  /** Something could not be loaded: the totals may be too low. */
  partial: boolean;
};

export type SchoolEventsResponse = {
  /** Teams whose event list could not be loaded. */
  missing?: number;
  generatedAt: number;
  events: SchoolEventItem[];
};

/** Where the field is in one division right now. */
export type DivisionNow = {
  id: number;
  name: string;
  /** Last match the field started. */
  current: { label: string; field: string | null; started: string } | null;
  /** current.started − current.scheduled, minutes (+ = behind schedule). */
  delayMin: number | null;
  total: number;
  done: number;
};

export type TeamAtEvent = {
  team: SchoolTeam;
  divisionId: number | null;
  rank: {
    rank: number;
    wins: number | null;
    losses: number | null;
    ties: number | null;
    avgPoints: number | null;
  } | null;
  /** This team's matches, in play order. */
  matches: Match[];
  /** Matches still to start in the division before our next one. */
  ahead: number | null;
  /** Next match's scheduled time pushed by the division delay. */
  eta: string | null;
  /** Match the field is on now in that division ("Q40"). */
  nowLabel: string | null;
  /** Best skills runs at this event (null = none yet). */
  skills: EventSkills | null;
};

export type EventSkills = {
  driver: number | null;
  programming: number | null;
  /** driver + programming best. */
  total: number;
  /** Attempts used (driver + programming). */
  attempts: number;
  driverAttempts: number;
  programmingAttempts: number;
  /** Skills rank at the event (lower = better). */
  rank: number | null;
};

/** Step 2 — one event, our teams in it. */
export type SchoolEventDetail = {
  generatedAt: number;
  event: SchoolEventInfo;
  program: ProgramCode;
  seasonId: number;
  timing: EventTiming;
  divisions: DivisionNow[];
  teams: TeamAtEvent[];
  /** id → number/name/country/rank for every team at the event (TeamChip). */
  teamNames: Record<string, import("@/components/TeamChip").TeamRef>;
  /** Qualification rankings, every team (one list per division, rank order). */
  rankings: RankRow[];
  /** Skills standings, every team (best total first). */
  skillsTable: SkillsRow[];
  /** Every match of the event, play order, trimmed to what the Matches tab draws. */
  allMatches: Match[];
  /** Every registered team (All-teams tab); number/name/flag come from teamNames. */
  roster: RosterRow[];
  /** Awards in the event's order; teamIds empty until the winner is announced. */
  awards: AwardRow[];
};

export type RosterRow = { teamId: number; organization: string | null; city: string | null; grade: string | null };

export type AwardRow = {
  id: number;
  title: string;
  teamIds: number[];
  /** Individual awards (volunteer, mentor …) name people, not teams. */
  people: string[];
  /** Qualifies the winner for a higher event (Signature / Worlds …). */
  qualifies: string[];
};

export type RankRow = {
  teamId: number;
  divisionId: number | null;
  rank: number;
  wins: number;
  losses: number;
  ties: number;
  wp: number | null;
  ap: number | null;
  sp: number | null;
  avgPoints: number | null;
  /** Computed from qualification scores (lib/opr); DPR/CCWM null for IQ. */
  opr: number | null;
  dpr: number | null;
  ccwm: number | null;
  /** Qualification matches played / scheduled (same "M x/y" as team cards). */
  played: number;
  total: number;
};

export type SkillsRow = {
  teamId: number;
  rank: number;
  total: number;
  driver: number | null;
  programming: number | null;
  attempts: number;
  driverAttempts: number;
  programmingAttempts: number;
};
