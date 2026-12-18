"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { cn } from "@/lib/utils";
import type { ProgramCode } from "@/lib/robotevents/programs";
import { SCHOOL_PROGRAMS, type SchoolEventItem, type SchoolEventsResponse } from "@/lib/school";
import { fmtRange, fmtTime, readLocal, writeLocal } from "@/lib/school-match";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { LiveDot, ProgramTabs } from "./parts";
import { PullToRefresh } from "@/components/PullToRefresh";
import { useSwipe } from "@/hooks/useSwipe";
import { TeamChip } from "@/components/TeamChip";
import { useMonitorText, type MonitorText } from "@/lib/i18n/monitor";

const CACHE_KEY = "vex-scout:school-events";
const TAB_KEY = "vex-scout:school-program";
const MODE_KEY = "vex-scout:school-mode";

type Mode = "mine" | "school";

/**
 * Coach monitor home: VEX IQ / V5 + My teams / Whole school on one row,
 * then the events our teams are in (live first, then soonest, past folded).
 * "My teams" = the teams picked in Settings. Opening always re-fetches fresh;
 * the last list shows meanwhile.
 */
export function SchoolEventsView() {
  const { t } = useMonitorText();
  const { settings } = useMonitorSettings();
  const [data, setData] = useState<SchoolEventsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, setLoading] = useState(false);
  const [program, setProgram] = useState<ProgramCode>("VIQRC");
  const [mode, setMode] = useState<Mode>("school");

  const load = useCallback(async (fresh: boolean) => {
    setLoading(true);
    try {
      const r = await fetch(`/api/school/events${fresh ? "?fresh=1" : ""}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Failed to load events");
      setData(j);
      writeLocal(CACHE_KEY, j);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const cached = readLocal<SchoolEventsResponse>(CACHE_KEY);
    if (cached) setData(cached);
    const tab = readLocal<ProgramCode>(TAB_KEY);
    if (tab && SCHOOL_PROGRAMS.some((p) => p.program === tab)) setProgram(tab);
    const m = readLocal<Mode>(MODE_KEY);
    if (m === "mine" || m === "school") setMode(m);
    // Server decides by data age (live: seconds; finished: a day).
    void load(false);
  }, [load]);

  const pick = (p: ProgramCode) => {
    setProgram(p);
    writeLocal(TAB_KEY, p);
  };
  const switchMode = (m: Mode) => {
    setMode(m);
    writeLocal(MODE_KEY, m);
  };

  // App-style: swipe left/right to switch VEX IQ ↔ VEX V5.
  const order = SCHOOL_PROGRAMS.map((p) => p.program);
  const idx = order.indexOf(program);
  useSwipe({
    onLeft: () => idx < order.length - 1 && pick(order[idx + 1]),
    onRight: () => idx > 0 && pick(order[idx - 1]),
  });

  const mine = useMemo(() => new Set(settings.myTeams), [settings.myTeams]);
  const filterMine = mode === "mine";

  const { current, past, counts } = useMemo(() => {
    const all = (data?.events ?? [])
      .map((e) => (filterMine ? { ...e, teams: e.teams.filter((x) => mine.has(x.number)) } : e))
      .filter((e) => e.teams.length);
    const counts = Object.fromEntries(
      SCHOOL_PROGRAMS.map((p) => [p.program, all.filter((e) => e.program === p.program && e.timing !== "past").length]),
    ) as Record<ProgramCode, number>;
    const list = all.filter((e) => e.program === program);
    return {
      current: list.filter((e) => e.timing !== "past"),
      past: list.filter((e) => e.timing === "past"),
      counts,
    };
  }, [data, program, filterMine, mine]);

  return (
    <PullToRefresh onRefresh={() => load(true)}>
    <div className="space-y-3" data-program={program}>
      <AppHeader
        title={t.title}
        subtitle={data ? `${t.updated} ${fmtTime(new Date(data.generatedAt).toISOString(), t.locale)}` : undefined}
      />

      {/* Filters on one row: program (logos) · my teams / whole school. */}
      <div className="flex items-center justify-between gap-2">
        <ProgramTabs value={program} onChange={pick} counts={counts} />
        <div className="inline-flex shrink-0 rounded-lg border border-border bg-card p-1">
          {(
            [
              ["mine", t.myTeam],
              ["school", t.wholeSchool],
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              aria-pressed={mode === m}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filterMine && !settings.myTeams.length && (
        <EmptyState
          title={t.noMyTeams}
          action={
            <Link href="/settings" className="text-sm font-semibold text-primary hover:underline">
              {t.openSettings} →
            </Link>
          }
        />
      )}

      {error && !data && <ErrorAlert message={error} size="md" />}
      {!data && !error && <LoadingState size="md" label={t.loadingEvents} />}

      {data && (!filterMine || settings.myTeams.length > 0) && (
        <>
          {current.length || past.length ? (
            <EventGroups events={[...current, ...past]} t={t} collapsePast row={(e) => <EventRow key={e.event.id} item={e} mine={filterMine} t={t} />} />
          ) : (
            <EmptyState title={t.noEvents} />
          )}
        </>
      )}
    </div>
    </PullToRefresh>
  );
}

/**
 * Event list in groups with headings — Live now · Next events · Past events
 * (past folded behind a toggle when `collapsePast`). Shared by the monitor
 * home and team search.
 */
export function EventGroups({
  events,
  row,
  t,
  collapsePast = false,
}: {
  events: SchoolEventItem[];
  row: (e: SchoolEventItem) => React.ReactNode;
  t: MonitorText;
  collapsePast?: boolean;
}) {
  const [showPast, setShowPast] = useState(!collapsePast);
  const groups = [
    { key: "live", label: t.liveNow, list: events.filter((e) => e.timing === "live") },
    { key: "next", label: t.nextEvents, list: events.filter((e) => e.timing === "upcoming") },
    { key: "past", label: t.pastEventsTitle, list: events.filter((e) => e.timing === "past") },
  ].filter((g) => g.list.length);
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <section key={g.key} className="space-y-1.5">
          {g.key === "past" && collapsePast ? (
            <button
              type="button"
              onClick={() => setShowPast((v) => !v)}
              className="text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              {g.label} · {g.list.length} {showPast ? "▴" : "▾"}
            </button>
          ) : (
            <h3 className="text-sm font-semibold text-muted-foreground">{g.label}</h3>
          )}
          {(g.key !== "past" || showPast) && <ul className="space-y-2">{g.list.map(row)}</ul>}
        </section>
      ))}
    </div>
  );
}

/** One event: status + dates + place on one line, name, team chips. Shared
 *  by the monitor home and team search (`href` overrides the link). */
export function EventRow({
  item,
  mine = false,
  href,
  t,
}: {
  item: SchoolEventItem;
  mine?: boolean;
  href?: string;
  t: MonitorText;
}) {
  const { event, timing, teams } = item;
  return (
    <li data-program={item.program}>
      <Link
        href={href ?? (mine ? `/school/${event.id}?mine=1` : `/school/${event.id}`)}
        className={cn(
          "flex items-center gap-2 rounded-lg border px-3 py-2.5 transition-colors",
          timing === "live" && "state-active border-2",
          timing === "upcoming" && "border-border bg-card hover:bg-muted/40",
          timing === "past" && "state-past",
        )}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            {timing === "live" && (
              <span className="inline-flex items-center gap-1 rounded bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground">
                <LiveDot /> {t.live}
              </span>
            )}
            <span className={cn(timing !== "live" && "font-semibold text-foreground")}>
              {fmtRange(event.start, event.end, t.locale)}
            </span>
            <span className="truncate">{[event.city, event.country].filter(Boolean).join(", ")}</span>
          </div>
          <div className="line-clamp-2 text-sm font-medium leading-snug">{event.name}</div>
          <div className="flex flex-wrap gap-1">
            {teams.map((x) => (
              <TeamChip key={x.id} team={{ number: x.number, name: x.teamName, country: x.country }} />
            ))}
          </div>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
