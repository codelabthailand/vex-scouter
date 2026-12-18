"use client";

import type { ProfileData } from "@/components/TeamProfileView";
import type { SchoolEventItem } from "@/lib/school";
import { readLocal, writeLocal } from "@/lib/school-match";

/*
 * Favorites season stats, kept on this device and refreshed in the
 * background: starring a team prefetches its stats right away; the
 * Favorites screen paints the stored copy instantly and only refetches
 * entries older than MAX_AGE.
 */

const KEY = "vex-scout:fav-stats";
const MAX_AGE = 60 * 60 * 1000; // 1 h — season stats change slowly

type Entry = { at: number; data: ProfileData; events?: SchoolEventItem[] };
export type FavStats = Entry;
export const favKey = (program: string, number: string) => `${program}:${number.toUpperCase()}`;

export function readFavStats(): Record<string, Entry> {
  return readLocal<Record<string, Entry>>(KEY) ?? {};
}

const inflight = new Map<string, Promise<Entry | null>>();

/**
 * Fetch + store one team's season stats AND its events (live / next / past)
 * — deduped, fire-and-forget safe.
 */
export function prefetchFavStats(program: string, number: string, force = false): Promise<Entry | null> {
  const k = favKey(program, number);
  const hit = readFavStats()[k];
  if (!force && hit?.events && Date.now() - hit.at < MAX_AGE) return Promise.resolve(hit);
  const running = inflight.get(k);
  if (running) return running;
  const n = encodeURIComponent(number);
  const p = Promise.all([
    fetch(`/api/team-profile?team=${n}&program=${program}`).then((r) => (r.ok ? r.json() : null)),
    fetch(`/api/school/team-search?number=${n}`).then((r) => (r.ok ? r.json() : null)),
  ])
    .then(([data, search]) => {
      if (!data) return null;
      const events: SchoolEventItem[] =
        (search?.results ?? []).find((x: { team: { program: string } }) => x.team.program === program)?.events ?? [];
      const entry: Entry = { at: Date.now(), data: data as ProfileData, events };
      writeLocal(KEY, { ...readFavStats(), [k]: entry });
      return entry;
    })
    .catch(() => null)
    .finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}
