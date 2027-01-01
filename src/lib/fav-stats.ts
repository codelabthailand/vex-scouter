"use client";

import type { SchoolEventItem } from "@/lib/school";
import { readLocal, timingOf, writeLocal } from "@/lib/school-match";
import type { WatchedTeam } from "@/lib/watchlist";

/*
 * Favorites: each starred team's events (live / next / past), kept on this
 * device and refreshed in the background. Starring prefetches right away;
 * the Favorites screen paints the stored copy instantly and refetches only
 * entries older than MAX_AGE. (Live match data is fetched by the screen.)
 */

const KEY = "vex-scout:fav-events";
const MAX_AGE = 60 * 60 * 1000; // event lists change slowly

export type FavEntry = { at: number; events: SchoolEventItem[] };
export const favKey = (program: string, number: string) => `${program}:${number.toUpperCase()}`;

export function readFavStats(): Record<string, FavEntry> {
  const all = readLocal<Record<string, FavEntry>>(KEY) ?? {};
  // Live / next / past by today's date, not by the day the copy was stored.
  for (const e of Object.values(all)) e.events = e.events.map((x) => ({ ...x, timing: timingOf(x.event) }));
  return all;
}

/** Sent on window when a team's stored events change. */
export const FAV_EVENTS_CHANGED = "vex-scout:fav-events-changed";

/** One row per event with every followed team in it. */
export function mergeEvents(items: WatchedTeam[], entries: Record<string, FavEntry>): SchoolEventItem[] {
  const byId = new Map<number, SchoolEventItem>();
  for (const it of items)
    for (const e of entries[favKey(it.program, it.teamNumber)]?.events ?? []) {
      const cur = byId.get(e.event.id) ?? { ...e, teams: [] };
      for (const tm of e.teams) if (!cur.teams.some((x) => x.number === tm.number)) cur.teams.push(tm);
      byId.set(e.event.id, cur);
    }
  return [...byId.values()];
}

const inflight = new Map<string, Promise<FavEntry | null>>();

/** Fetch + store one team's events (deduped). Fire-and-forget safe. */
export function prefetchFavStats(program: string, number: string, force = false): Promise<FavEntry | null> {
  const k = favKey(program, number);
  const hit = readFavStats()[k];
  if (!force && hit && Date.now() - hit.at < MAX_AGE) return Promise.resolve(hit);
  const running = inflight.get(k);
  if (running) return running;
  const p = fetch(`/api/school/team-search?number=${encodeURIComponent(number)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((search) => {
      if (!search) return null;
      const events: SchoolEventItem[] =
        (search.results ?? []).find((x: { team: { program: string } }) => x.team.program === program)?.events ?? [];
      const entry: FavEntry = { at: Date.now(), events };
      writeLocal(KEY, { ...readFavStats(), [k]: entry });
      window.dispatchEvent(new Event(FAV_EVENTS_CHANGED));
      return entry;
    })
    .catch(() => null)
    .finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}

/* Live snapshot per favorite (the team's row at its live event + its chip
   ref) — painted instantly next time, then refreshed. */
const LIVE_KEY = "vex-scout:fav-live";
export type FavLive = {
  at: number;
  x: import("@/lib/school").TeamAtEvent;
  ref: import("@/components/TeamChip").TeamRef | undefined;
};
export function readFavLive(): Record<string, FavLive> {
  return readLocal<Record<string, FavLive>>(LIVE_KEY) ?? {};
}
export function writeFavLive(map: Record<string, FavLive>) {
  writeLocal(LIVE_KEY, map);
}
