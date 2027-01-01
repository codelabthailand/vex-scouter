import { after } from "next/server";
import {
  getDivisionRankings,
  getEvent,
  getEventAwards,
  getEventMatches,
  getEventSkills,
  getEventTeams,
} from "@/lib/robotevents/events";
import type { Award, EventRef, Match, Ranking, Skill, Team } from "@/lib/robotevents/schemas";
import { DATA_AGE, timingOf } from "@/lib/school-match";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import { rest, supabaseConfigured } from "@/lib/supabase-rest";

/*
 * Shared snapshot of one event's RobotEvents data in Supabase
 * (public.vexhub_event_cache — migration codelab-school-supa
 * 20261218_vexhub_event_cache.sql). Screens read every part in ONE query;
 * stale parts are refreshed in the background (after the response), never
 * while the user waits — except a part we have never stored, or a
 * pull-to-refresh (`fresh`) during a live event.
 * Without Supabase env (local dev) it falls back to RobotEvents directly.
 */

export type EventData = {
  event: EventRef;
  matches: Match[];
  rankings: Ranking[];
  teams: Team[];
  skills: Skill[];
  awards: Award[];
};

type Part = "event" | "matches" | "rankings" | "teams" | "skills" | "awards";
type Row = { part: Part; data: unknown; fetched_at: string };

const TABLE = "vexhub_event_cache";
/** Pull-to-refresh never re-fetches data younger than this. */
const MIN_FRESH_SEC = 15;
/** A refresh lock expires after this, in case a server died mid-refresh. */
const LOCK_SEC = 60;

/** One fetcher per part (RobotEvents; revalidate 0 — this table IS the cache). */
const FETCHERS: Record<Part, (id: number, event: EventRef | null) => Promise<unknown>> = {
  event: (id) => getEvent(id),
  matches: (_id, event) => getEventMatches(event!, 0),
  rankings: async (id, event) =>
    (
      await Promise.all(
        (event?.divisions ?? []).map((d) => getDivisionRankings(id, d.id, 0).catch(() => [] as Ranking[])),
      )
    ).flat(),
  teams: (id) => getEventTeams(id),
  skills: (id) => getEventSkills(id, 0),
  awards: (id) => getEventAwards(id, 0),
};

/** Max age (seconds) per part, by the event's state (central DATA_AGE). */
function maxAgeOf(part: Part, event: EventRef): number {
  const age = DATA_AGE[timingOf(event)];
  if (part === "matches") return age.matches;
  if (part === "rankings") return age.rankings;
  if (part === "skills") return age.skills;
  // Winners are announced during the event; afterwards they never change.
  if (part === "awards") return timingOf(event) === "past" ? 86400 : 600;
  return 3600; // event info + roster rarely change
}

const ageSec = (row: Row | undefined) => (row ? (Date.now() - Date.parse(row.fetched_at)) / 1000 : Infinity);

async function write(eventId: number, part: Part, data: unknown) {
  await rest(`${TABLE}?on_conflict=event_id,part`, {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: JSON.stringify({ event_id: eventId, part, data, fetched_at: new Date().toISOString(), refreshing_until: null }),
  });
}

/** Take the refresh lock of an existing row; false = another server has it. */
async function claim(eventId: number, part: Part): Promise<boolean> {
  const now = encodeURIComponent(new Date().toISOString());
  const until = new Date(Date.now() + LOCK_SEC * 1000).toISOString();
  const rows = await rest(
    `${TABLE}?event_id=eq.${eventId}&part=eq.${part}&or=(refreshing_until.is.null,refreshing_until.lt.${now})&select=part`,
    { method: "PATCH", prefer: "return=representation", body: JSON.stringify({ refreshing_until: until }) },
  );
  return Array.isArray(rows) && rows.length > 0;
}

/** Fetch a part and store it. An empty list never replaces data we had (rate limit / blip). */
async function refresh(eventId: number, part: Part, event: EventRef | null, old?: unknown): Promise<unknown> {
  const data = await FETCHERS[part](eventId, event);
  const emptyOverFull = Array.isArray(data) && !data.length && Array.isArray(old) && old.length;
  if (emptyOverFull) {
    await rest(`${TABLE}?event_id=eq.${eventId}&part=eq.${part}`, {
      method: "PATCH",
      prefer: "return=minimal",
      body: JSON.stringify({ refreshing_until: null }),
    }).catch(() => {});
    return old;
  }
  await write(eventId, part, data).catch((e) => console.warn(`[event-cache] write ${eventId}/${part}`, e));
  return data;
}

// Same-instance dedupe: one background refresh per event part at a time.
const inFlight = new Set<string>();

function refreshLater(eventId: number, part: Part, event: EventRef | null, old: unknown) {
  const key = `${eventId}:${part}`;
  if (inFlight.has(key)) return;
  inFlight.add(key);
  after(async () => {
    try {
      if (await claim(eventId, part)) await refresh(eventId, part, event, old);
    } catch (e) {
      console.warn(`[event-cache] refresh ${key}`, e);
    } finally {
      inFlight.delete(key);
    }
  });
}

async function direct(eventId: number): Promise<EventData> {
  const event = await getEvent(eventId);
  const [matches, rankings, teams, skills, awards] = await Promise.all(
    (["matches", "rankings", "teams", "skills", "awards"] as const).map((p) =>
      FETCHERS[p](eventId, event).catch(() => []),
    ),
  );
  return {
    event,
    matches: matches as Match[],
    rankings: rankings as Ranking[],
    teams: teams as Team[],
    skills: skills as Skill[],
    awards: awards as Award[],
  };
}

/**
 * Awards of many events: one Supabase read, then only what was never stored
 * (two at a time, RobotEvents is limited). null = could not be loaded.
 */
export async function loadManyAwards(events: { id: number; start: string | null; end: string | null }[]): Promise<Map<number, Award[] | null>> {
  const out = new Map<number, Award[] | null>();
  if (!events.length) return out;
  const stored = supabaseConfigured()
    ? (((await rest(`${TABLE}?event_id=in.(${events.map((e) => e.id).join(",")})&part=eq.awards&select=event_id,part,data,fetched_at`).catch(
        () => null,
      )) ?? []) as (Row & { event_id: number })[])
    : null;
  const byId = new Map((stored ?? []).map((r) => [r.event_id, r]));
  await mapWithConcurrency(events, 2, async (e) => {
    const row = byId.get(e.id);
    if (row) {
      out.set(e.id, row.data as Award[]);
      if (ageSec(row) > (timingOf(e) === "past" ? 86400 : 600)) refreshLater(e.id, "awards", null, row.data);
      return;
    }
    const load = stored ? refresh(e.id, "awards", null) : getEventAwards(e.id, 3600);
    out.set(e.id, (await load.catch(() => null)) as Award[] | null);
  });
  return out;
}

/** Every part of one event: one Supabase read, background refresh of stale parts. */
export async function loadEventData(eventId: number, opts: { fresh?: boolean } = {}): Promise<EventData> {
  if (!supabaseConfigured()) return direct(eventId);
  let rows: Row[];
  try {
    rows = ((await rest(`${TABLE}?event_id=eq.${eventId}&select=part,data,fetched_at`)) ?? []) as Row[];
  } catch (e) {
    console.warn("[event-cache] read failed, going direct", e);
    return direct(eventId);
  }
  const byPart = new Map(rows.map((r) => [r.part, r]));

  // Event info first: divisions + live/upcoming/past decide everything else.
  const eventRow = byPart.get("event");
  let event = eventRow?.data as EventRef | undefined;
  if (!event) event = (await refresh(eventId, "event", null)) as EventRef;
  else if (ageSec(eventRow) > maxAgeOf("event", event)) refreshLater(eventId, "event", null, event);
  const live = timingOf(event) === "live";

  const parts = ["matches", "rankings", "teams", "skills", "awards"] as const;
  const values = await Promise.all(
    parts.map(async (part) => {
      const row = byPart.get(part);
      const age = ageSec(row);
      const now = !row || (opts.fresh && live && part !== "teams" && age > MIN_FRESH_SEC);
      if (now) {
        try {
          return await refresh(eventId, part, event!, row?.data);
        } catch (e) {
          console.warn(`[event-cache] fetch ${eventId}/${part}`, e);
          return row?.data ?? [];
        }
      }
      if (age > maxAgeOf(part, event!)) refreshLater(eventId, part, event!, row!.data);
      return row!.data;
    }),
  );
  const [matches, rankings, teams, skills, awards] = values;
  return {
    event,
    matches: matches as Match[],
    rankings: rankings as Ranking[],
    teams: teams as Team[],
    skills: skills as Skill[],
    awards: awards as Award[],
  };
}
