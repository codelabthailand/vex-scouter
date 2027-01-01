"use client";

import { useEffect, useState } from "react";
import { useFavorites } from "@/lib/favorites";
import { FAV_EVENTS_CHANGED, mergeEvents, readFavStats } from "@/lib/fav-stats";
import type { SchoolEventItem } from "@/lib/school";
import { readLocal, writeLocal } from "@/lib/school-match";

/*
 * Which event the "Events" tab opens (owner, 1 Jan 2027): the app picks it
 * from the dates, nobody pins anything. While a followed team plays, the tab
 * IS that event, also after the app was closed; when it is over the tab is the
 * list again. Several at once (IQ + V5) → the one opened last.
 */

const LAST_KEY = "vex-scout:last-live-event";

/** The list itself, even during an event ("/monitor" alone opens the live one). */
export const EVENT_LIST_HREF = "/monitor?list=1";

/** One event, following every followed team in it. */
export const eventHref = (e: SchoolEventItem) =>
  `/monitor/${e.event.id}?track=${e.teams.map((x) => encodeURIComponent(x.number)).join(",")}`;

export const rememberEvent = (id: number) => writeLocal(LAST_KEY, id);

/** The live event to open: the last one opened, else the one with most followed teams. */
export function pickLive(events: SchoolEventItem[]): SchoolEventItem | null {
  const live = events.filter((e) => e.timing === "live");
  if (!live.length) return null;
  const last = readLocal<number>(LAST_KEY);
  return live.find((e) => e.event.id === last) ?? [...live].sort((a, b) => b.teams.length - a.teams.length)[0];
}

/** Followed teams' events as stored on this device (no request of its own). */
export function useFollowedEvents(): SchoolEventItem[] {
  const { items } = useFavorites();
  const [events, setEvents] = useState<SchoolEventItem[]>([]);
  useEffect(() => {
    const read = () => setEvents(mergeEvents(items, readFavStats()));
    const id = requestAnimationFrame(read);
    window.addEventListener(FAV_EVENTS_CHANGED, read);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener(FAV_EVENTS_CHANGED, read);
    };
  }, [items]);
  return events;
}
