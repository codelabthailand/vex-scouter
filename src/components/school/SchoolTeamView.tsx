"use client";

import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import Link from "next/link";
import { useMonitorText } from "@/lib/i18n/monitor";
import { Star } from "lucide-react";
import { useWatchlist } from "@/lib/watchlist";
import { eventHref, useFollowedEvents } from "@/lib/followed-events";
import { prefetchFavStats } from "@/lib/fav-stats";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { TeamStatsBody, refreshTeamStats, selfRef, type TeamStatsTarget } from "@/components/TeamStats";
import { PullToRefresh } from "@/components/PullToRefresh";
import type { SchoolEventDetail } from "@/lib/school";
import { readLocal } from "@/lib/school-match";

/**
 * Team screen inside an event (phone-app style): header = the team chip
 * (flag · number · name · rank · W/L/T) with back to the event; body =
 * "This event" matches + "Season" stats. Any team, ours or not.
 */
export function SchoolTeamView({
  eventId,
  number,
  program,
  seasonId,
  back,
}: {
  eventId: number;
  number: string;
  program: string;
  seasonId: number | null;
  /** Where this screen was opened from (Teams search, Favorites); default = its event. */
  back?: string;
}) {
  // The event screen's last snapshot gives ranks/records + the event name
  // instantly; the body adds the full roster once its matches load.
  // Read after mount (localStorage isn't there during SSR → no hydration mismatch).
  const [cached, setCached] = useState<SchoolEventDetail | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setCached(readLocal<SchoolEventDetail>(`vex-scout:school-event:${eventId}`)),
    );
    return () => cancelAnimationFrame(id);
  }, [eventId]);
  const { t } = useMonitorText();
  const [roster, setRoster] = useState<Record<string, TeamRef>>({});
  const { has, toggle } = useWatchlist();
  // Watchlist is in localStorage → only trust it after mount (no hydration mismatch).
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  // The whole event follows ALL my teams there, not only this one.
  const followed = useFollowedEvents().find((e) => e.event.id === eventId && e.teams.some((x) => x.number === number));
  const wholeEvent = followed ? eventHref(followed) : `/monitor/${eventId}?track=${encodeURIComponent(number)}`;
  const starred = mounted && has(number, program);
  const target: TeamStatsTarget = {
    number,
    program,
    seasonId,
    eventId,
    eventName: cached?.event.name,
    names: cached?.teamNames,
  };

  // Pull to refresh: remount the body; it asks for fresh data, the old stays visible.
  const [rev, setRev] = useState(0);
  const refresh = async () => {
    refreshTeamStats(target);
    setRev((n) => n + 1);
    await new Promise((r) => setTimeout(r, 800));
  };

  return (
    <PullToRefresh onRefresh={refresh}>
      <div data-program={program}>
      <AppHeader
        back={back ?? wholeEvent}
        action={
          <button
            type="button"
            aria-label="favorite"
            onClick={() => {
              // Starring → load its stats in the background for Favorites.
              if (!starred) void prefetchFavStats(program, number);
              toggle({
                // Team id from the event roster (Favorites uses it for season stats).
                teamId: Number(Object.entries({ ...roster, ...(target.names ?? {}) }).find(([, r]) => r.number === number)?.[0]) || null,
                teamNumber: number,
                teamName: selfRef(target, roster).name ?? null,
                program,
              });
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full text-primary hover:bg-muted"
          >
            <Star className={starred ? "h-5 w-5 fill-current" : "h-5 w-5"} />
          </button>
        }
        title={<TeamChip team={selfRef(target, roster)} variant="plain" size="lg" />}
        // School first (owner): who the team is, then where it plays.
        subtitle={[selfRef(target, roster).org, cached?.event.name].filter(Boolean).join(" · ") || undefined}
      />
      <Link
        href={wholeEventHref(eventId, wholeEvent, back)}
        className="mb-3 inline-block text-sm text-primary hover:underline"
      >
        {t.wholeEvent} →
      </Link>
      <TeamStatsBody key={`${number}:${rev}`} target={target} onRoster={setRoster} />
      </div>
    </PullToRefresh>
  );
}

/**
 * "Whole event": came from this event's screen → that same screen (same
 * followed teams) on the Matches tab; otherwise (search, Favorites, a shared
 * link) → the event with the followed teams, or just this one.
 */
function wholeEventHref(eventId: number, wholeEvent: string, back?: string): string {
  if (back) {
    const u = new URL(back, "http://x");
    if (u.pathname === `/monitor/${eventId}`) {
      u.searchParams.set("tab", "matches");
      return u.pathname + u.search;
    }
  }
  return `${wholeEvent}&tab=matches`;
}
