"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, Pencil } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Flag } from "@/components/Flag";
import { PullToRefresh } from "@/components/PullToRefresh";
import { TeamChip } from "@/components/TeamChip";
import { teamScreenHref } from "@/components/TeamStats";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/loading-state";
import { Switch } from "@/components/ui/switch";
import { useNow } from "@/hooks/useNow";
import { useFavorites } from "@/lib/favorites";
import { favKey, prefetchFavStats, readFavLive, readFavStats, writeFavLive, type FavEntry, type FavLive } from "@/lib/fav-stats";
import { useMonitorText, type MonitorText } from "@/lib/i18n/monitor";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import type { ProgramCode } from "@/lib/robotevents/programs";
import type { SchoolEventDetail, SchoolEventItem } from "@/lib/school";
import { matchStarted, readLocal, writeLocal } from "@/lib/school-match";
import type { WatchedTeam } from "@/lib/watchlist";
import { eventCacheKey, useEventScope } from "./event-scope";
import { EventStats, MatchScope, NextFacts } from "./match-parts";
import { ResultsLink } from "./ResultsLink";
import { NotifyToggle } from "./NotifyToggle";
import { DateTile, LiveDot, ProgramTabs } from "./parts";
import { EventGroups, EventRow } from "./SchoolEventsView";
import { TeamCard } from "./SchoolEventView";

const LIVE_REFRESH_MS = 30_000;
const LIVE_FILTER_FROM = 4; // fewer teams fit one screen, no filter needed

const keyOf = (it: WatchedTeam) => favKey(it.program, it.teamNumber);
const sameNumber = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

/** The event that matters now: being played, else the next one. */
function currentEvent(entry: FavEntry | undefined): SchoolEventItem | undefined {
  const evs = entry?.events ?? [];
  return evs.find((e) => e.timing === "live") ?? evs.find((e) => e.timing === "upcoming");
}

/** Whole calendar days from today to the event. */
function daysUntil(start: string | null, now: number): number | null {
  if (!start) return null;
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((midnight(new Date(start)) - midnight(new Date(now))) / 86_400_000);
}
const whenText = (start: string | null, now: number, t: MonitorText) => {
  const n = daysUntil(start, now);
  return n == null ? "" : n <= 0 ? t.today : n === 1 ? t.tomorrow : t.inDays(n);
};

/**
 * Home = "how is my team doing".
 *   One team  (a parent): everything on one screen: next match, queue, field,
 *             rank, last result; without a live event a countdown to the next.
 *   Many (a coach): one card per team, the team that plays soonest on top.
 *   None      → the picker (/teams).
 * Event lists are kept on the device and refreshed in the background
 * (lib/fav-stats); live data every 30 s.
 */
export function MyTeamsView() {
  const { t } = useMonitorText();
  const { items, mounted } = useFavorites();
  const router = useRouter();
  useEffect(() => {
    if (mounted && !items.length) router.replace("/teams");
  }, [mounted, items.length, router]);

  const [events, setEvents] = useState<Record<string, FavEntry>>({});
  const [live, setLive] = useState<Record<string, FavLive>>({});
  const [details, setDetails] = useState<Record<number, SchoolEventDetail>>({});

  // Teams at the same live event share ONE request (?track=A,B).
  const loadLive = useCallback(async (list: WatchedTeam[], entries: Record<string, FavEntry>, fresh: boolean) => {
    const byEvent = new Map<number, WatchedTeam[]>();
    for (const it of list) {
      const ev = currentEvent(entries[keyOf(it)]);
      if (ev?.timing === "live") byEvent.set(ev.event.id, [...(byEvent.get(ev.event.id) ?? []), it]);
    }
    await mapWithConcurrency([...byEvent.entries()], 2, async ([eventId, teams]) => {
      const numbers = teams.map((x) => x.teamNumber);
      const key = eventCacheKey(eventId, numbers);
      const stored = fresh ? null : readLocal<SchoolEventDetail>(key);
      if (stored) setDetails((cur) => ({ [eventId]: stored, ...cur }));
      try {
        const r = await fetch(`/api/school/events/${eventId}?${fresh ? "fresh=1&" : ""}track=${numbers.map(encodeURIComponent).join(",")}`);
        if (!r.ok) return;
        const d = (await r.json()) as SchoolEventDetail;
        writeLocal(key, d);
        setDetails((cur) => ({ ...cur, [eventId]: d }));
        const rows: Record<string, FavLive> = {};
        for (const it of teams) {
          const x = d.teams.find((tt) => sameNumber(tt.team.number, it.teamNumber));
          if (x) rows[keyOf(it)] = { at: Date.now(), x, ref: d.teamNames[String(x.team.id)] };
        }
        writeFavLive({ ...readFavLive(), ...rows });
        setLive((cur) => ({ ...cur, ...rows }));
      } catch {
        // offline: the stored copy stays on screen
      }
    });
  }, []);

  const loadAll = useCallback(
    async (force: boolean) => {
      const next: Record<string, FavEntry> = { ...readFavStats() };
      await mapWithConcurrency(items, 2, async (it) => {
        const e = await prefetchFavStats(it.program, it.teamNumber, force);
        // No answer (offline, unknown team): an empty list ends the loading.
        next[keyOf(it)] = e ?? next[keyOf(it)] ?? { at: 0, events: [] };
        setEvents((cur) => ({ ...cur, [keyOf(it)]: next[keyOf(it)] }));
      });
      await loadLive(items, next, force);
    },
    [items, loadLive],
  );

  // Stored copy paints at once; then the network.
  useEffect(() => {
    if (!mounted || !items.length) return;
    const id = requestAnimationFrame(() => {
      setEvents(readFavStats());
      setLive(readFavLive());
      void loadAll(false);
    });
    return () => cancelAnimationFrame(id);
  }, [items, mounted, loadAll]);

  const isLive = (it: WatchedTeam) => currentEvent(events[keyOf(it)])?.timing === "live";
  const liveCount = items.filter(isLive).length;
  useEffect(() => {
    if (!liveCount) return;
    const id = setInterval(() => {
      if (!document.hidden) void loadLive(items, events, true);
    }, LIVE_REFRESH_MS);
    return () => clearInterval(id);
  }, [liveCount, items, events, loadLive]);

  const one = items.length === 1 ? items[0] : null;
  return (
    <PullToRefresh onRefresh={() => loadAll(true)}>
      <AppHeader
        title={t.navTeams}
        action={
          <Link href="/teams" className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-muted">
            <Pencil className="h-4 w-4" /> {t.editTeams}
          </Link>
        }
      />
      <div className="space-y-4">
        {!items.length && <LoadingState size="md" label={t.loading} />}
        {one && (
          <OneTeam it={one} entry={events[keyOf(one)]} detail={details[currentEvent(events[keyOf(one)])?.event.id ?? 0]} t={t} />
        )}
        {items.length > 1 && <ManyTeams items={items} events={events} live={live} liveCount={liveCount} isLive={isLive} t={t} />}
        {items.length > 0 && <NotifyToggle home />}
        {one && <OtherEvents it={one} entry={events[keyOf(one)]} t={t} />}
        {items.length > 0 && <ResultsLink />}
      </div>
    </PullToRefresh>
  );
}

/* ───────────── one team ───────────── */

function OneTeam({ it, entry, detail, t }: { it: WatchedTeam; entry: FavEntry | undefined; detail: SchoolEventDetail | undefined; t: MonitorText }) {
  const now = useNow();
  const scope = useEventScope(detail);
  const cur = currentEvent(entry);
  if (!entry) return <LoadingState size="md" label={t.loading} />;

  const info = entry.events[0]?.teams[0];
  const chip = <TeamChip team={{ number: it.teamNumber, name: info?.teamName ?? it.teamName, country: info?.country }} variant="plain" size="lg" />;
  if (!cur)
    return (
      <section data-program={it.program} className="app-card space-y-2 px-4 py-4">
        {chip}
        <p className="text-base text-muted-foreground">{t.noNextEvent}</p>
      </section>
    );

  const teamHref = teamScreenHref({ number: it.teamNumber, program: it.program, eventId: cur.event.id }, "/");
  if (cur.timing !== "live")
    return (
      <Link href={teamHref} data-program={it.program} className="app-card block space-y-3 px-4 py-4">
        {chip}
        <span className="flex items-center gap-4">
          <DateTile start={cur.event.start} end={cur.event.end} locale={t.locale} size="lg" />
          <span className="min-w-0">
            <span className="block text-base text-muted-foreground">{t.nextEvent}</span>
            <span className="block text-2xl font-bold leading-tight text-primary">{whenText(cur.event.start, now, t)}</span>
          </span>
        </span>
        <span className="flex items-center gap-2">
          <EventFacts e={cur} />
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </span>
      </Link>
    );

  const x = detail?.teams.find((tt) => sameNumber(tt.team.number, it.teamNumber));
  return (
    <section data-program={it.program} className="space-y-3">
      <LiveLine e={cur} />
      {detail && x ? (
        <MatchScope.Provider value={scope}>
          <TeamCard x={x} data={detail} now={now} t={t} back="/" />
        </MatchScope.Provider>
      ) : (
        <div className="app-card space-y-3 px-4 py-4">
          {chip}
          <LoadingState label={t.loading} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button asChild size="lg">
          <Link href={teamHref}>{t.allTeamMatches}</Link>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <Link href={`/monitor/${cur.event.id}?track=${encodeURIComponent(it.teamNumber)}`}>{t.seeEvent}</Link>
        </Button>
      </div>
    </section>
  );
}

function LiveLine({ e }: { e: SchoolEventItem }) {
  const { t } = useMonitorText();
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-2.5 py-1 font-semibold text-primary-foreground">
        <LiveDot /> {t.live}
      </span>
      <span className="line-clamp-2 min-w-0 font-medium leading-snug">{e.event.name}</span>
    </div>
  );
}

function EventFacts({ e }: { e: SchoolEventItem }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="line-clamp-2 text-base font-semibold leading-snug">{e.event.name}</span>
      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Flag country={e.event.country} />
          {[e.event.city, e.event.country].filter(Boolean).join(", ")}
        </span>
      </span>
    </span>
  );
}

/** The rest of the team's season under the main card. */
function OtherEvents({ it, entry, t }: { it: WatchedTeam; entry: FavEntry | undefined; t: MonitorText }) {
  const cur = currentEvent(entry);
  const rest = (entry?.events ?? []).filter((e) => e.event.id !== cur?.event.id);
  if (!rest.length) return null;
  return (
    <section data-program={it.program} className="space-y-2">
      <h2 className="text-base font-semibold">{t.otherEvents}</h2>
      <EventGroups
        events={rest}
        t={t}
        row={(e) => (
          <EventRow key={e.event.id} item={e} href={teamScreenHref({ number: it.teamNumber, program: it.program, eventId: e.event.id }, "/")} hideTeams t={t} />
        )}
      />
    </section>
  );
}

/* ───────────── many teams ───────────── */

function ManyTeams({
  items,
  events,
  live,
  liveCount,
  isLive,
  t,
}: {
  items: WatchedTeam[];
  events: Record<string, FavEntry>;
  live: Record<string, FavLive>;
  liveCount: number;
  isLive: (it: WatchedTeam) => boolean;
  t: MonitorText;
}) {
  const [liveOnly, setLiveOnly] = useState(false);
  const [picked, setPicked] = useState<ProgramCode | null>(null);

  // Plays soonest first: next match at a live event, then finished there,
  // then the next event's date, then teams without one.
  const sorted = useMemo(() => {
    const rank = (it: WatchedTeam): [number, number] => {
      const cur = currentEvent(events[keyOf(it)]);
      if (!cur) return [3, 0];
      if (cur.timing !== "live") return [2, new Date(cur.event.start ?? 0).getTime()];
      const x = live[keyOf(it)]?.x;
      const next = x?.matches.find((m) => !matchStarted(m));
      const at = x?.eta ?? next?.scheduled;
      return next ? [0, at ? new Date(at).getTime() : Number.MAX_SAFE_INTEGER] : [1, 0];
    };
    return [...items].sort((a, b) => {
      const [ga, ta] = rank(a);
      const [gb, tb] = rank(b);
      return ga - gb || ta - tb || a.teamNumber.localeCompare(b.teamNumber, undefined, { numeric: true });
    });
  }, [items, events, live]);

  const counts: Partial<Record<ProgramCode, number>> = {};
  for (const it of items) counts[it.program as ProgramCode] = (counts[it.program as ProgramCode] ?? 0) + 1;
  const both = Object.keys(counts).length > 1;
  // The program of the team that plays soonest opens first. A picked tab whose
  // last team was removed falls back to the same rule.
  const program = picked && counts[picked] ? picked : (sorted[0].program as ProgramCode);
  const shown = sorted.filter((it) => it.program === program && (!liveOnly || isLive(it)));

  return (
    <div className="space-y-3">
      {both && <ProgramTabs value={program} onChange={setPicked} counts={counts} size="lg" />}
      {items.length >= LIVE_FILTER_FROM && liveCount > 0 && (
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-base font-medium">
          <span>
            {t.live} <span className="font-mono tabular-nums">{liveCount}</span>
          </span>
          <Switch checked={liveOnly} onChange={setLiveOnly} label={t.live} />
        </label>
      )}
      {!shown.length && <p className="py-8 text-center text-base text-muted-foreground">{t.noLiveFavorites}</p>}
      <ul data-program={program} className="space-y-3">
        {shown.map((it) => (
          <TeamRow key={keyOf(it)} it={it} entry={events[keyOf(it)]} live={isLive(it) ? live[keyOf(it)] : undefined} t={t} />
        ))}
      </ul>
    </div>
  );
}

function TeamRow({ it, entry, live, t }: { it: WatchedTeam; entry: FavEntry | undefined; live: FavLive | undefined; t: MonitorText }) {
  const now = useNow();
  const cur = currentEvent(entry);
  const { x, ref } = live ?? {};
  const info = entry?.events[0]?.teams[0];
  const next = x?.matches.find((m) => !matchStarted(m)) ?? null;
  const isLive = cur?.timing === "live";
  return (
    <li>
      <Link
        href={
          cur
            ? teamScreenHref({ number: it.teamNumber, program: it.program, eventId: cur.event.id }, "/")
            : `/find?q=${encodeURIComponent(it.teamNumber)}`
        }
        className="app-card flex items-center gap-2 px-4 py-3.5"
      >
        <span className="min-w-0 flex-1 space-y-2">
          <TeamChip
            team={{
              number: it.teamNumber,
              name: ref?.name ?? info?.teamName ?? it.teamName,
              country: ref?.country ?? info?.country,
              rank: ref?.rank ?? x?.rank?.rank ?? null,
              record: ref?.record ?? null,
              avg: ref?.avg ?? null,
            }}
            variant="plain"
            size="lg"
          />
          {!entry && <LoadingState label={t.loading} />}
          {entry && !cur && <span className="block text-sm text-muted-foreground">{t.noNextEvent}</span>}
          {isLive && <LiveLine e={cur} />}
          {isLive && x && <EventStats matches={x.matches} teamId={x.team.id} skills={x.skills} t={t} compact />}
          {next && x && <NextFacts match={next} queue={x.ahead != null ? { ahead: x.ahead, eta: x.eta, nowLabel: x.nowLabel } : null} now={now} t={t} />}
          {cur && !isLive && (
            <span className="flex items-start gap-3">
              <DateTile start={cur.event.start} end={cur.event.end} locale={t.locale} />
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-bold leading-snug text-primary">{whenText(cur.event.start, now, t)}</span>
                <EventFacts e={cur} />
              </span>
            </span>
          )}
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
