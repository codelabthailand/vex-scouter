"use client";

import type { ProfileData } from "@/components/TeamProfileView";
import { readLocal, writeLocal } from "@/lib/school-match";

/*
 * Favorites season stats, kept on this device and refreshed in the
 * background: starring a team prefetches its stats right away; the
 * Favorites screen paints the stored copy instantly and only refetches
 * entries older than MAX_AGE.
 */

const KEY = "vex-scout:fav-stats";
const MAX_AGE = 60 * 60 * 1000; // 1 h — season stats change slowly

type Entry = { at: number; data: ProfileData };
export const favKey = (program: string, number: string) => `${program}:${number.toUpperCase()}`;

export function readFavStats(): Record<string, Entry> {
  return readLocal<Record<string, Entry>>(KEY) ?? {};
}

const inflight = new Map<string, Promise<ProfileData | null>>();

/** Fetch + store one team's stats (deduped). Fire-and-forget safe. */
export function prefetchFavStats(program: string, number: string, force = false): Promise<ProfileData | null> {
  const k = favKey(program, number);
  const hit = readFavStats()[k];
  if (!force && hit && Date.now() - hit.at < MAX_AGE) return Promise.resolve(hit.data);
  const running = inflight.get(k);
  if (running) return running;
  const p = fetch(`/api/team-profile?team=${encodeURIComponent(number)}&program=${program}`)
    .then(async (r) => (r.ok ? ((await r.json()) as ProfileData) : null))
    .then((data) => {
      if (data) writeLocal(KEY, { ...readFavStats(), [k]: { at: Date.now(), data } });
      return data;
    })
    .catch(() => null)
    .finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}
