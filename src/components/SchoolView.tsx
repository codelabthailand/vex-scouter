"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Clock, Loader2, MapPin, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { cn } from "@/lib/utils";
import { leagueFromProgram } from "@/lib/league";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import type { Match } from "@/lib/robotevents/schemas";
import { SCHOOL_PREFIXES } from "@/lib/school";
import {
  cooperativeScore,
  isCooperativeMatch,
  isPlayed,
  matchLabel,
} from "./MatchVIARow";
import type { SchoolTeam } from "@/app/api/school/teams/route";
import type { MonitorTeam } from "@/app/api/school/monitor/route";

/*
 * Coach monitor: one card per active team. Answers at a glance —
 *   • where each team is competing (live / just finished / next event)
 *   • NEXT match: time, field, who with (IQ: partner · V5: partner + 2 opponents)
 *   • LAST match: score (IQ) or W/L + score (V5)
 * Teams at a live event refresh every 60 s.
 */

const REFRESH_MS = 60_000;
const PROGRAM_SHORT: Record<string, string> = { VIQRC: "IQ", V5RC: "V5" };

type Load =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ok"; d: MonitorTeam };
type Filter = "all" | "VIQRC" | "V5RC";

const keyOf = (t: SchoolTeam) => `${t.program}:${t.number}`;

function compareTeamNumber(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true });
}

function fmtTime(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

function fmtDay(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function fmtUntil(iso: string | null | undefined, now: number): string | null {
  if (!iso) return null;
  const min = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (min < -1) return `${-min} min late`;
  if (min <= 1) return "now";
  if (min < 60) return `in ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `in ${h} h ${min % 60} min`;
  return null;
}

/* ───────────── match helpers (our team's point of view) ───────────── */

type Side = {
  partners: number[];
  opponents: number[];
  ourColor: string | null;
  ourScore: number | null;
  theirScore: number | null;
};

function sideOf(m: Match, teamId: number): Side {
  const ids = (a: Match["alliances"][number] | undefined) =>
    (a?.teams ?? []).filter((t) => !t.sitting).map((t) => t.team.id);
  if (isCooperativeMatch(m)) {
    // IQ: the two "alliances" are the two teams playing together.
    return {
      partners: m.alliances.flatMap(ids).filter((id) => id !== teamId),
      opponents: [],
      ourColor: null,
      ourScore: cooperativeScore(m),
      theirScore: null,
    };
  }
  const ours = m.alliances.find((a) => a.teams?.some((t) => t.team.id === teamId));
  const theirs = m.alliances.find((a) => a !== ours);
  return {
    partners: ids(ours).filter((id) => id !== teamId),
    opponents: ids(theirs),
    ourColor: ours?.color ?? null,
    ourScore: ours?.score ?? null,
    theirScore: theirs?.score ?? null,
  };
}

// A match counts as played once it has a score OR the field has started it —
// scores often upload minutes later and must not keep it as "next".
const hasPlayed = (m: Match) => isPlayed(m) || !!m.started;

function splitMatches(matches: Match[]) {
  const played = matches.filter(hasPlayed);
  const upcoming = matches.filter((m) => !hasPlayed(m));
  return { last: played.at(-1) ?? null, next: upcoming[0] ?? null, played: played.length };
}

/* ─────────────────────────── View ─────────────────────────── */

export function SchoolView() {
  const [teams, setTeams] = useState<SchoolTeam[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, Load>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Roster: our prefixes, registered this season only.
  useEffect(() => {
    fetch("/api/school/teams")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to load teams");
        return (j.teams as SchoolTeam[])
          .filter((t) => t.registered)
          .sort((a, b) => compareTeamNumber(a.number, b.number));
      })
      .then(setTeams)
      .catch((e) => setError((e as Error).message));
  }, []);

  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const loadTeams = useCallback(async (list: SchoolTeam[]) => {
    setRefreshing(true);
    await mapWithConcurrency(list, 3, async (t) => {
      let next: Load;
      try {
        const r = await fetch(`/api/school/monitor?teamId=${t.id}&program=${t.program}`, {
          cache: "no-store",
        });
        if (!r.ok) throw new Error();
        next = { state: "ok", d: (await r.json()) as MonitorTeam };
      } catch {
        // A failed refresh keeps the last good data.
        const prev = dataRef.current[keyOf(t)];
        next = prev?.state === "ok" ? prev : { state: "error" };
      }
      setData((cur) => ({ ...cur, [keyOf(t)]: next }));
    });
    setUpdatedAt(Date.now());
    setRefreshing(false);
  }, []);

  // First load: every team.
  useEffect(() => {
    if (!teams?.length) return;
    setData(Object.fromEntries(teams.map((t) => [keyOf(t), { state: "loading" } as Load])));
    void loadTeams(teams);
  }, [teams, loadTeams]);

  // Auto-refresh live teams; tick the clock for "in N min".
  useEffect(() => {
    if (!teams?.length) return;
    const refresh = setInterval(() => {
      const live = teams.filter((t) => {
        const l = dataRef.current[keyOf(t)];
        return l?.state === "ok" && l.d.status === "live";
      });
      if (live.length) void loadTeams(live);
    }, REFRESH_MS);
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
    };
  }, [teams, loadTeams]);

  // Live teams first (soonest next match on top), then just-finished, upcoming, idle.
  const rows = useMemo(() => {
    const list = (teams ?? []).filter((t) => filter === "all" || t.program === filter);
    const order = (t: SchoolTeam): [number, number] => {
      const l = data[keyOf(t)];
      if (l?.state !== "ok") return [9, 0];
      const d = l.d;
      const { next } = splitMatches(d.matches);
      if (d.status === "live" && next) return [0, new Date(next.scheduled ?? 0).getTime()];
      if (d.status === "live") return [1, 0];
      if (d.status === "recent") return [2, 0];
      if (d.status === "upcoming") return [3, new Date(d.event?.start ?? 0).getTime()];
      return [4, 0];
    };
    return [...list].sort((a, b) => {
      const [ga, ta] = order(a);
      const [gb, tb] = order(b);
      return ga - gb || ta - tb || compareTeamNumber(a.number, b.number);
    });
  }, [teams, data, filter]);

  // Headline: how many teams are live + the earliest next match.
  const headline = useMemo(() => {
    let best: { team: SchoolTeam; match: Match } | null = null;
    let live = 0;
    const events = new Set<number>();
    for (const t of teams ?? []) {
      const l = data[keyOf(t)];
      if (l?.state !== "ok" || l.d.status !== "live") continue;
      live++;
      if (l.d.event) events.add(l.d.event.id);
      const { next } = splitMatches(l.d.matches);
      if (
        next?.scheduled &&
        (!best ||
          new Date(next.scheduled).getTime() < new Date(best.match.scheduled ?? 0).getTime())
      ) {
        best = { team: t, match: next };
      }
    }
    return { best, live, events: events.size };
  }, [teams, data]);

  if (error) return <ErrorAlert message={error} size="md" />;
  if (!teams) return <LoadingState size="md" label="Loading our teams…" />;
  if (!teams.length) {
    return (
      <EmptyState
        title="No registered teams found."
        description={`Team numbers come from lib/school.ts (${SCHOOL_PREFIXES.flatMap((p) => p.prefixes).join(", ")}).`}
      />
    );
  }

  const counts: Record<Filter, number> = {
    all: teams.length,
    VIQRC: teams.filter((t) => t.program === "VIQRC").length,
    V5RC: teams.filter((t) => t.program === "V5RC").length,
  };

  return (
    <div className="space-y-4">
      {/* Headline strip */}
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-sm">
            {headline.live > 0 ? (
              <>
                <LiveDot />
                <span className="font-semibold">
                  {headline.live} team{headline.live !== 1 ? "s" : ""} competing now
                </span>
                <span className="text-muted-foreground">
                  · {headline.events} event{headline.events !== 1 ? "s" : ""}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">No team is competing right now</span>
            )}
          </div>
          {headline.best && (
            <div className="text-base">
              <span className="text-muted-foreground">Next up: </span>
              <span className="font-mono font-bold text-primary">{headline.best.team.number}</span>{" "}
              <span className="font-semibold">{matchLabel(headline.best.match)}</span>
              {" · "}
              {fmtTime(headline.best.match.scheduled)}
              {headline.best.match.field && <> · {headline.best.match.field}</>}{" "}
              <span className="font-semibold text-brand-orange">
                {fmtUntil(headline.best.match.scheduled, now)}
              </span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {updatedAt && (
            <span className="text-xs text-muted-foreground">
              Updated {fmtTime(new Date(updatedAt).toISOString())}
            </span>
          )}
          <Button variant="outline" onClick={() => void loadTeams(teams)} disabled={refreshing}>
            <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} /> Refresh
          </Button>
        </div>
      </section>

      {/* Filter */}
      <div className="flex gap-1.5">
        {(["all", "VIQRC", "V5RC"] as Filter[]).map((f) => (
          <Button
            key={f}
            variant={filter === f ? "default" : "outline"}
            size="sm"
            onClick={() => setFilter(f)}
          >
            {f === "all" ? "All" : PROGRAM_SHORT[f]} · {counts[f]}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((t) => (
          <TeamCard key={t.id} team={t} load={data[keyOf(t)]} now={now} />
        ))}
      </div>
    </div>
  );
}

function LiveDot() {
  return (
    <span className="relative flex h-2.5 w-2.5 shrink-0">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
    </span>
  );
}

/* ─────────────────────────── Card ─────────────────────────── */

function TeamCard({ team, load, now }: { team: SchoolTeam; load: Load | undefined; now: number }) {
  const d = load?.state === "ok" ? load.d : null;
  const isIQ = team.program === "VIQRC";
  const league = leagueFromProgram(team.program);
  const params = new URLSearchParams({ team: team.number });
  if (d) params.set("season", String(d.seasonId));
  const teamHref = league ? `/${league}?${params.toString()}` : null;

  const { next, last, played } = d ? splitMatches(d.matches) : { next: null, last: null, played: 0 };
  const names = d?.teamNames ?? {};
  const live = d?.status === "live";
  const atEvent = d?.status === "live" || d?.status === "recent";

  return (
    <article
      className={cn(
        "flex flex-col rounded-lg border bg-card",
        live ? "border-red-500/40" : "border-border",
      )}
    >
      {/* Header: number · name · program · rank */}
      <header className="flex items-start gap-2 border-b border-border/60 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            {teamHref ? (
              <Link href={teamHref} className="font-mono text-lg font-bold text-primary hover:underline">
                {team.number}
              </Link>
            ) : (
              <span className="font-mono text-lg font-bold text-primary">{team.number}</span>
            )}
            <span className="truncate text-sm">{team.teamName ?? ""}</span>
          </div>
          {team.grade && <div className="text-xs text-muted-foreground">{team.grade}</div>}
        </div>
        <Badge variant={isIQ ? "brand" : "default"} className="shrink-0 text-[10px]">
          {PROGRAM_SHORT[team.program] ?? team.program}
        </Badge>
        {atEvent && d?.rank && (
          <div className="shrink-0 text-right">
            <div className="font-mono text-lg font-bold leading-none">#{d.rank.rank}</div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">rank</div>
          </div>
        )}
      </header>

      {/* Event line */}
      <div className="flex items-start gap-2 px-3 py-2 text-sm">
        {!load || load.state === "loading" ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : load.state === "error" ? (
          <span className="text-xs text-muted-foreground">Couldn&apos;t load — tap Refresh</span>
        ) : d?.event ? (
          <>
            {live ? (
              <span className="mt-1.5">
                <LiveDot />
              </span>
            ) : (
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <div className="min-w-0">
              <Link
                href={`/events/${d.event.id}?program=${team.program}&season=${d.seasonId}&myTeam=${team.number}`}
                className="line-clamp-2 hover:underline"
              >
                {d.event.name}
              </Link>
              <div className="text-xs text-muted-foreground">
                {live ? "Competing now" : d.status === "recent" ? "Just finished" : "Next event"}
                {" · "}
                {fmtDay(d.event.start)}
                {d.event.end && fmtDay(d.event.end) !== fmtDay(d.event.start) && ` – ${fmtDay(d.event.end)}`}
                {d.event.city && ` · ${d.event.city}`}
              </div>
            </div>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">No events scheduled this season</span>
        )}
      </div>

      {/* Next / last match — only at (or just after) an event */}
      {d && atEvent && (
        <div className="space-y-2 px-3 pb-3">
          {next ? (
            <MatchBlock kind="next" match={next} teamId={team.id} names={names} now={now} />
          ) : (
            <div className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
              {d.matches.length ? "No more scheduled matches" : "Match schedule not published yet"}
            </div>
          )}
          {last && <MatchBlock kind="last" match={last} teamId={team.id} names={names} now={now} />}
        </div>
      )}

      {/* Footer: progress + record */}
      {d && atEvent && d.matches.length > 0 && (
        <footer className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t border-border/60 px-3 py-2 text-xs text-muted-foreground">
          <span>
            Played <b className="text-foreground">{played}</b>/{d.matches.length}
          </span>
          {d.rank && !isIQ && (
            <span>
              W-L-T{" "}
              <b className="text-foreground">
                {d.rank.wins ?? 0}-{d.rank.losses ?? 0}-{d.rank.ties ?? 0}
              </b>
            </span>
          )}
          {d.rank?.avgPoints != null && (
            <span>
              Avg <b className="text-foreground">{d.rank.avgPoints.toFixed(1)}</b>
            </span>
          )}
        </footer>
      )}
      {d && !live && d.nextEvent && (
        <div className="mt-auto truncate border-t border-border/60 px-3 py-2 text-xs text-muted-foreground">
          Then {fmtDay(d.nextEvent.start)} · {d.nextEvent.name}
        </div>
      )}
    </article>
  );
}

function TeamChip({
  id,
  names,
  color,
}: {
  id: number;
  names: MonitorTeam["teamNames"];
  color?: string | null;
}) {
  const info = names[String(id)];
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-full items-baseline gap-1 rounded-md border px-1.5 py-0.5",
        color === "red" && "border-red-500/40 bg-red-500/10",
        color === "blue" && "border-blue-500/40 bg-blue-500/10",
        color !== "red" && color !== "blue" && "border-border bg-background",
      )}
    >
      <span className="font-mono text-sm font-semibold">{info?.number ?? `#${id}`}</span>
      {info?.name && <span className="truncate text-xs text-muted-foreground">{info.name}</span>}
    </span>
  );
}

function MatchBlock({
  kind,
  match,
  teamId,
  names,
  now,
}: {
  kind: "next" | "last";
  match: Match;
  teamId: number;
  names: MonitorTeam["teamNames"];
  now: number;
}) {
  const side = sideOf(match, teamId);
  const coop = isCooperativeMatch(match);
  const otherColor = side.ourColor === "red" ? "blue" : side.ourColor === "blue" ? "red" : null;
  const until = kind === "next" ? fmtUntil(match.scheduled, now) : null;

  let result: React.ReactNode = null;
  if (kind === "last") {
    if (coop) {
      result = (
        <span className="font-mono text-xl font-bold">
          {side.ourScore ?? "—"}{" "}
          <span className="text-xs font-normal text-muted-foreground">pts</span>
        </span>
      );
    } else {
      const us = side.ourScore ?? 0;
      const them = side.theirScore ?? 0;
      const wlt = us > them ? "W" : us < them ? "L" : "T";
      result = (
        <span className="flex items-baseline gap-1.5">
          <span
            className={cn(
              "rounded px-1.5 text-sm font-bold text-white",
              wlt === "W" ? "bg-green-600" : wlt === "L" ? "bg-red-600" : "bg-muted-foreground",
            )}
          >
            {wlt}
          </span>
          <span className="font-mono text-xl font-bold">
            {us}–{them}
          </span>
        </span>
      );
    }
  }

  return (
    <div
      className={cn(
        "rounded-md border px-3 py-2",
        kind === "next" ? "border-brand-orange/50 bg-brand-orange-soft" : "border-border bg-muted/30",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {kind === "next" ? "Next" : "Last"}
          </span>
          <span className="font-mono text-base font-bold">{matchLabel(match)}</span>
          {kind === "next" && (
            <>
              <span className="inline-flex items-center gap-1 text-sm">
                <Clock className="h-3.5 w-3.5" /> {fmtTime(match.scheduled)}
              </span>
              {match.field && (
                <span className="inline-flex items-center gap-1 text-sm">
                  <MapPin className="h-3.5 w-3.5" /> {match.field}
                </span>
              )}
            </>
          )}
        </div>
        {until && <span className="shrink-0 text-sm font-semibold text-brand-orange">{until}</span>}
        {result}
      </div>

      <div className="mt-1.5 space-y-1 text-sm">
        {coop ? (
          <Line label="Partner">
            {side.partners.length ? (
              side.partners.map((id) => <TeamChip key={id} id={id} names={names} />)
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            )}
          </Line>
        ) : (
          <>
            <Line label={side.ourColor ? `With · ${side.ourColor}` : "With"}>
              {side.partners.map((id) => (
                <TeamChip key={id} id={id} names={names} color={side.ourColor} />
              ))}
            </Line>
            <Line label="vs">
              {side.opponents.map((id) => (
                <TeamChip key={id} id={id} names={names} color={otherColor} />
              ))}
            </Line>
          </>
        )}
      </div>
    </div>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}
