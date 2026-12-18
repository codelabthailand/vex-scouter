"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/AppShell";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { cn } from "@/lib/utils";
import type { ProgramCode } from "@/lib/robotevents/programs";
import {
  SCHOOL_PROGRAMS,
  type SchoolEventItem,
  type SchoolEventsResponse,
} from "@/lib/school";
import { fmtRange, fmtTime, readLocal, writeLocal } from "@/lib/school-match";
import { LiveDot, ProgramTabs } from "./parts";
import { useSwipe } from "@/hooks/useSwipe";
import { TeamChip } from "@/components/TeamChip";
import { useMonitorText, type MonitorText } from "@/lib/i18n/monitor";

const CACHE_KEY = "vex-scout:school-events";
const TAB_KEY = "vex-scout:school-program";
const MODE_KEY = "vex-scout:school-mode";
const TEAM_KEY = "vex-scout:school-team";

type Mode = "team" | "school";

/**
 * Step 1 of the coach monitor: pick VEX IQ / V5, then pick an event our teams
 * are entered in. Live events first, then upcoming (soonest first), then past.
 * Opening the page always re-fetches fresh; the last list shows meanwhile.
 */
export function SchoolEventsView() {
  const { t } = useMonitorText();
  const [data, setData] = useState<SchoolEventsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [program, setProgram] = useState<ProgramCode>("VIQRC");
  const [showPast, setShowPast] = useState(false);
  // Mode 1 "My team": one team only. Mode 2 "School": every team (bulk).
  const [mode, setMode] = useState<Mode>("school");
  const [myTeam, setMyTeam] = useState<string | null>(null);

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
    if (m === "team" || m === "school") setMode(m);
    setMyTeam(readLocal<string>(TEAM_KEY));
    void load(true);
  }, [load]);

  const pick = (p: ProgramCode) => {
    setProgram(p);
    writeLocal(TAB_KEY, p);
  };

  // App-style: swipe left/right to switch VEX IQ ↔ VEX V5.
  const order = SCHOOL_PROGRAMS.map((p) => p.program);
  const idx = order.indexOf(program);
  useSwipe({
    onLeft: () => idx < order.length - 1 && pick(order[idx + 1]),
    onRight: () => idx > 0 && pick(order[idx - 1]),
  });

  const switchMode = (m: Mode) => {
    setMode(m);
    writeLocal(MODE_KEY, m);
  };
  const pickTeam = (n: string) => {
    setMyTeam(n);
    writeLocal(TEAM_KEY, n);
  };

  // Our teams in this program (from the events they're entered in).
  const programTeams = useMemo(() => {
    const m = new Map<string, string | null>();
    for (const e of data?.events ?? []) {
      if (e.program !== program) continue;
      for (const t of e.teams) m.set(t.number, t.teamName);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
  }, [data, program]);
  const teamFilter =
    mode === "team" && myTeam && programTeams.some(([n]) => n === myTeam) ? myTeam : null;

  const { current, past, counts } = useMemo(() => {
    const all = (data?.events ?? []).filter(
      (e) => !teamFilter || e.teams.some((t) => t.number === teamFilter),
    );
    const counts = Object.fromEntries(
      SCHOOL_PROGRAMS.map((p) => [
        p.program,
        all.filter((e) => e.program === p.program && e.timing !== "past").length,
      ]),
    ) as Record<ProgramCode, number>;
    const mine = all.filter((e) => e.program === program);
    return {
      current: mine.filter((e) => e.timing !== "past"),
      past: mine.filter((e) => e.timing === "past"),
      counts,
    };
  }, [data, program, teamFilter]);

  return (
    <div className="space-y-4">
      <PageHeader title={t.title} subtitle={t.subtitle} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ProgramTabs value={program} onChange={pick} counts={counts} />
        <div className="flex items-center gap-2">
          {data && (
            <span className="text-xs text-muted-foreground">
              {t.updated} {fmtTime(new Date(data.generatedAt).toISOString(), t.locale)}
            </span>
          )}
          <Button variant="outline" onClick={() => void load(true)} disabled={loading}>
            <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} /> {t.refresh}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-border bg-card p-1">
          {(
            [
              ["team", t.myTeam],
              ["school", t.wholeSchool],
            ] as [Mode, string][]
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => switchMode(m)}
              aria-pressed={mode === m}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === "team" && (
          <div className="flex flex-wrap gap-1.5">
            {programTeams.map(([n, name]) => (
              <button
                key={n}
                type="button"
                onClick={() => pickTeam(n)}
                aria-pressed={teamFilter === n}
                className={cn(
                  "rounded-md border px-2 py-1 text-sm transition-colors",
                  teamFilter === n
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card hover:bg-muted/40",
                )}
              >
                <span className="font-mono font-semibold">{n}</span>
                {name && <span className="ml-1 text-xs text-muted-foreground">{name}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {mode === "team" && !teamFilter && data && (
        <EmptyState title={t.pickTeam} />
      )}

      {error && !data && <ErrorAlert message={error} size="md" />}
      {!data && !error && <LoadingState size="md" label={t.loadingEvents} />}

      {data && (mode === "school" || teamFilter) && (
        <>
          {current.length ? (
            <ul className="space-y-2">
              {current.map((e) => (
                <EventRow key={e.event.id} item={e} team={teamFilter} t={t} />
              ))}
            </ul>
          ) : (
            <EmptyState title={t.noEvents} />
          )}

          {past.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowPast((v) => !v)}
                className="px-1 py-2 text-sm text-muted-foreground hover:text-foreground"
              >
                {showPast ? t.hidePast : t.showPast} · {past.length}
              </button>
              {showPast && (
                <ul className="space-y-2">
                  {past.map((e) => (
                    <EventRow key={e.event.id} item={e} team={teamFilter} t={t} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function EventRow({ item, team, t }: { item: SchoolEventItem; team: string | null; t: MonitorText }) {
  const { event, timing } = item;
  const teams = team ? item.teams.filter((t) => t.number === team) : item.teams;
  return (
    <li>
      <Link
        href={team ? `/school/${event.id}?team=${team}` : `/school/${event.id}`}
        className={cn(
          "flex items-center gap-3 rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-muted/40",
          timing === "live" ? "state-active border-2 hover:bg-primary/25" : "border-border",
          timing === "past" && "state-past",
        )}
      >
        <div className="w-24 shrink-0">
          {timing === "live" ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2 py-1 text-sm font-semibold text-primary-foreground">
              <LiveDot /> {t.live}
            </span>
          ) : (
            <span className="text-sm font-medium">{fmtRange(event.start, event.end, t.locale)}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-base font-medium">{event.name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {timing === "live" && <span>{fmtRange(event.start, event.end, t.locale)} ·</span>}
            {[event.city, event.country].filter(Boolean).join(", ")}
            <span className="ml-1 flex flex-wrap gap-1">
              {teams.map((tm) => (
                <TeamChip key={tm.id} team={{ number: tm.number, name: tm.teamName, country: tm.country }} />
              ))}
            </span>
          </div>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
