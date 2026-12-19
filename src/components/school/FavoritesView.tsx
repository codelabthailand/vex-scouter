"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, Star } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/ui/empty-state";
import { TeamChip } from "@/components/TeamChip";
import { PullToRefresh } from "@/components/PullToRefresh";
import { useWatchlist, type WatchedTeam } from "@/lib/watchlist";
import { useMonitorText, type MonitorText } from "@/lib/i18n/monitor";
import type { ProgramCode } from "@/lib/robotevents/programs";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import type { SchoolEventDetail, SchoolEventItem } from "@/lib/school";
import { fmtRange, matchStarted } from "@/lib/school-match";
import { favKey, prefetchFavStats, readFavLive, readFavStats, writeFavLive, type FavEntry, type FavLive } from "@/lib/fav-stats";
import { Skeleton } from "@/components/ui/skeleton";
import { teamScreenHref } from "@/components/TeamStats";
import { useNow } from "@/hooks/useNow";
import { cn } from "@/lib/utils";
import { EventStats, NextFacts } from "./match-parts";
import { LiveDot, ProgramTabs } from "./parts";

const LIVE_REFRESH_MS = 60_000;

/**
 * Favorites = "how are my starred teams doing TODAY". Per team:
 *   at a live event → rank · W/L/T, matches played, event skills, and the
 *     next match (time · field · queue · countdown) — tap → event screen;
 *   otherwise → just the next event and its dates.
 * Past events: a link to the team's event list. Event lists are prefetched
 * in the background (lib/fav-stats); live data refreshes every minute.
 */
export function FavoritesView() {
  const { t } = useMonitorText();
  const { items: stored } = useWatchlist();
  // Watchlist is in localStorage → render after mount (no hydration mismatch).
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const items = useMemo(() => (mounted ? stored : []), [mounted, stored]);

  const [events, setEvents] = useState<Record<string, FavEntry>>({});
  const [live, setLive] = useState<Record<string, FavLive>>({});

  const currentOf = useCallback(
    (k: string): SchoolEventItem | undefined => {
      const evs = events[k]?.events ?? [];
      return evs.find((e) => e.timing === "live") ?? evs.find((e) => e.timing === "upcoming");
    },
    [events],
  );
  const isLive = useCallback(
    (it: WatchedTeam) => currentOf(favKey(it.program, it.teamNumber))?.timing === "live",
    [currentOf],
  );
  // Top filter: every favorite, or only teams competing right now.
  const [liveOnly, setLiveOnly] = useState(false);
  const liveCount = items.filter(isLive).length;

  const groups = useMemo(() => {
    const m = new Map<string, WatchedTeam[]>();
    for (const it of items) {
      if (liveOnly && !isLive(it)) continue;
      m.set(it.program, [...(m.get(it.program) ?? []), it]);
    }
    return [...m.entries()].sort(([a], [b]) => (a === "VIQRC" ? -1 : b === "VIQRC" ? 1 : 0));
  }, [items, liveOnly, isLive]);

  // IQ | V5 tabs (owner): one program at a time. Default = the one with teams
  // competing now, else the first that has favorites.
  const [picked, setPicked] = useState<ProgramCode | null>(null);
  const counts = useMemo(
    () => Object.fromEntries(groups.map(([p, list]) => [p, list.length])) as Partial<Record<ProgramCode, number>>,
    [groups],
  );
  const program: ProgramCode =
    picked ??
    ((items.find(isLive)?.program ?? groups[0]?.[0] ?? "VIQRC") as ProgramCode);
  const shown = groups.filter(([p]) => p === program);

  // Live event detail: favorites at the same event share ONE request
  // (?track=A,B), so a screen of starred teams is a couple of calls.
  const loadLive = useCallback(async (list: WatchedTeam[], entries: Record<string, FavEntry>) => {
    const byEvent = new Map<number, string[]>();
    for (const it of list) {
      const ev = (entries[favKey(it.program, it.teamNumber)]?.events ?? []).find((e) => e.timing === "live");
      if (ev) byEvent.set(ev.event.id, [...(byEvent.get(ev.event.id) ?? []), it.teamNumber]);
    }
    await mapWithConcurrency([...byEvent.entries()], 2, async ([eventId, numbers]) => {
      try {
        const r = await fetch(`/api/school/events/${eventId}?track=${numbers.map(encodeURIComponent).join(",")}`);
        if (!r.ok) return;
        const d = (await r.json()) as SchoolEventDetail;
        setLive((cur) => {
          const next = { ...cur };
          for (const it of list) {
            if (!numbers.includes(it.teamNumber)) continue;
            const x = d.teams.find((tt) => tt.team.number.toUpperCase() === it.teamNumber.toUpperCase());
            if (x) next[favKey(it.program, it.teamNumber)] = { at: Date.now(), x, ref: d.teamNames[String(x.team.id)] };
          }
          writeFavLive({ ...readFavLive(), ...next });
          return next;
        });
      } catch {
        // optional
      }
    });
  }, []);

  // Stored lists paint instantly; stale ones refresh in the background.
  useEffect(() => {
    if (!mounted) return;
    let off = false;
    const storedEvents = readFavStats();
    const storedLive = readFavLive();
    const id = requestAnimationFrame(() => {
      setEvents(storedEvents);
      setLive(storedLive);
    });
    void (async () => {
      const fresh: Record<string, FavEntry> = { ...storedEvents };
      await mapWithConcurrency(items, 2, async (it) => {
        const e = await prefetchFavStats(it.program, it.teamNumber);
        if (e) fresh[favKey(it.program, it.teamNumber)] = e;
      });
      if (off) return;
      setEvents(fresh);
      await loadLive(items, fresh);
    })();
    return () => {
      off = true;
      cancelAnimationFrame(id);
    };
  }, [items, mounted, loadLive]);

  // Keep live teams fresh while the screen is open.
  useEffect(() => {
    if (!Object.keys(live).length) return;
    const id = setInterval(() => void loadLive(items, events), LIVE_REFRESH_MS);
    return () => clearInterval(id);
  }, [live, items, events, loadLive]);

  return (
    <PullToRefresh onRefresh={() => loadLive(items, events)}>
      <div className="space-y-4">
        <AppHeader
          title={t.favorites}
          action={
            mounted && items.length > 0 ? (
              // Live-only toggle (owner: just a switch, top right).
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                <span className={liveOnly ? "text-primary" : "text-muted-foreground"}>
                  {t.live} <span className="font-mono tabular-nums">{liveCount}</span>
                </span>
                <Switch checked={liveOnly} onChange={setLiveOnly} />
              </label>
            ) : undefined
          }
        />
        {mounted && !items.length && <EmptyState icon={<Star className="h-8 w-8" />} title={t.favoritesEmpty} />}
        {mounted && items.length > 0 && (
          <ProgramTabs value={program} onChange={setPicked} counts={counts} size="lg" />
        )}
        {mounted && items.length > 0 && !shown.length && (
          <p className="py-8 text-center text-sm text-muted-foreground">{liveOnly ? t.noLiveFavorites : t.favoritesEmpty}</p>
        )}
        {shown.map(([program, list]) => (
          <section key={program} data-program={program} className="space-y-1.5">
            <ul className="space-y-2">
              {list.map((it) => {
                const k = favKey(program, it.teamNumber);
                return (
                  <FavoriteRow
                    key={k}
                    it={it}
                    loading={!events[k]}
                    current={currentOf(k)}
                    pastCount={(events[k]?.events ?? []).filter((e) => e.timing === "past").length}
                    live={currentOf(k)?.timing === "live" ? live[k] : undefined}
                    t={t}
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </PullToRefresh>
  );
}

function FavoriteRow({
  it,
  loading,
  current,
  pastCount,
  live,
  t,
}: {
  it: WatchedTeam;
  /** Nothing stored yet for this team → skeleton while it loads. */
  loading: boolean;
  current: SchoolEventItem | undefined;
  pastCount: number;
  live: FavLive | undefined;
  t: MonitorText;
}) {
  const now = useNow();
  const x = live?.x;
  const ref = live?.ref;
  const next = x?.matches.find((m) => !matchStarted(m)) ?? null;
  // Single-team screen for this event (not the whole-school event view).
  const eventHref = current
    ? teamScreenHref({ number: it.teamNumber, program: it.program, eventId: current.event.id }, "/watching")
    : null;

  return (
    <li className="space-y-2 rounded-lg border border-border bg-card px-3 py-2">
      {/* Team + how it is doing at this event (rank · W/L/T in the chip). */}
      <Link
        href={eventHref ?? `/find?q=${encodeURIComponent(it.teamNumber)}`}
        className="flex items-center gap-2"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <TeamChip
            team={{
              number: it.teamNumber,
              name: ref?.name ?? x?.team.teamName ?? it.teamName,
              country: ref?.country ?? x?.team.country,
              rank: ref?.rank ?? x?.rank?.rank ?? null,
              record: ref?.record ?? null,
              avg: ref?.avg ?? null,
            }}
            variant="plain"
            size="lg"
          />
          {x && <EventStats matches={x.matches} teamId={x.team.id} skills={x.skills} t={t} compact />}
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>

      {loading && (
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-8 w-full" />
        </div>
      )}

      {current && eventHref && (
        <Link
          href={eventHref}
          className={cn("block space-y-1.5 rounded-md border px-2.5 py-1.5 text-sm", current.timing === "live" ? "state-active" : "state-future")}
        >
          <span className="flex items-center gap-2">
            {current.timing === "live" ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground">
                <LiveDot /> {t.live}
              </span>
            ) : (
              <span className="shrink-0 font-semibold">{fmtRange(current.event.start, current.event.end, t.locale)}</span>
            )}
            <span className="min-w-0 flex-1 truncate">{current.event.name}</span>
          </span>
          {/* Today: the next match, so it isn't missed. */}
          {next && x && <NextFacts match={next} queue={x.ahead != null ? { ahead: x.ahead, eta: x.eta, nowLabel: x.nowLabel } : null} now={now} t={t} />}
        </Link>
      )}

      {pastCount > 0 && (
        <Link href={`/find?q=${encodeURIComponent(it.teamNumber)}`} className="inline-block text-xs text-muted-foreground hover:text-foreground">
          {t.pastEvents(pastCount)} →
        </Link>
      )}
    </li>
  );
}
