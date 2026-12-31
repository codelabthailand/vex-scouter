"use client";

import { useEffect, useMemo, useState } from "react";
import { useWatchlist } from "@/lib/watchlist";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import type { SchoolEventItem } from "@/lib/school";
import { favKey, prefetchFavStats, readFavStats, type FavEntry } from "@/lib/fav-stats";

/*
 * Favorites = THE list of followed teams for the whole app (Monitor,
 * Favorites, team screens, notifications). Stored in the watchlist
 * (localStorage). This hook gives the list after mount (no hydration
 * mismatch) and every favorite's events merged per event (Monitor home).
 */
export function useFavorites() {
  const { items: stored, has, toggle, remove, addMany, removeMany } = useWatchlist();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const items = useMemo(() => (mounted ? stored : []), [mounted, stored]);
  return { items, mounted, has: (n: string, p: string) => mounted && has(n, p), toggle, remove, addMany, removeMany };
}

/** Events of all favorites, one row per event with every favorite in it. */
export function useFavoriteEvents() {
  const { items, mounted } = useFavorites();
  const [entries, setEntries] = useState<Record<string, FavEntry>>({});
  const [loading, setLoading] = useState(false);

  const load = async (force = false) => {
    setLoading(true);
    const next: Record<string, FavEntry> = { ...readFavStats() };
    await mapWithConcurrency(items, 2, async (it) => {
      const e = await prefetchFavStats(it.program, it.teamNumber, force);
      if (e) next[favKey(it.program, it.teamNumber)] = e;
    });
    setEntries(next);
    setLoading(false);
  };

  useEffect(() => {
    if (!mounted) return;
    const id = requestAnimationFrame(() => setEntries(readFavStats()));
    void load();
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, items]);

  const events = useMemo(() => {
    const byId = new Map<number, SchoolEventItem>();
    for (const it of items) {
      for (const e of entries[favKey(it.program, it.teamNumber)]?.events ?? []) {
        const cur = byId.get(e.event.id) ?? { ...e, teams: [] };
        for (const tm of e.teams) if (!cur.teams.some((x) => x.number === tm.number)) cur.teams.push(tm);
        byId.set(e.event.id, cur);
      }
    }
    return [...byId.values()];
  }, [items, entries]);

  return { items, mounted, events, loading, reload: () => load(true) };
}
