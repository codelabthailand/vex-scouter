"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Clock, MapPin, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { cn } from "@/lib/utils";
import { otherAlliance, toAlliance } from "@/lib/alliance";
import { useMonitorText, type MonitorText } from "@/lib/i18n/monitor";
import type { Match } from "@/lib/robotevents/schemas";
import type { SchoolEventDetail, TeamAtEvent } from "@/lib/school";
import {
  fmtRange,
  fmtTime,
  fmtUntil,
  isCoop,
  matchLabel,
  matchStarted,
  readLocal,
  sideOf,
  writeLocal,
} from "@/lib/school-match";
import { LiveDot, ProgramLogo } from "./parts";

const REFRESH_MS = 30_000;

type Names = SchoolEventDetail["teamNames"];

/** Program + season of the open event, so every TeamChip can open team stats. */
const EventCtx = createContext<{ program?: string; seasonId?: number }>({});

const refOf = (names: Names, id: number): TeamRef => names[String(id)] ?? { number: `#${id}` };

/**
 * Step 2 of the coach monitor: our teams at one event.
 * Per division: which match the field is on + how far behind schedule.
 * Per team: NEXT (queue position, ETA, field, partner / opponents) and LAST.
 * `team` set = "My team" mode: that team only + its full schedule.
 * Fresh fetch on open, then every 30 s while the event is live.
 */
export function SchoolEventView({ eventId, team }: { eventId: number; team: string | null }) {
  const { t } = useMonitorText();
  const cacheKey = `vex-scout:school-event:${eventId}`;
  const [data, setData] = useState<SchoolEventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(
    async (fresh: boolean) => {
      setLoading(true);
      try {
        const r = await fetch(`/api/school/events/${eventId}${fresh ? "?fresh=1" : ""}`, {
          cache: "no-store",
        });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to load event");
        setData(j);
        writeLocal(cacheKey, j);
        setError(null);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [eventId, cacheKey],
  );

  useEffect(() => {
    const cached = readLocal<SchoolEventDetail>(cacheKey);
    if (cached) setData(cached);
    void load(true);
  }, [cacheKey, load]);

  const live = data?.timing === "live";
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    const refresh = live ? setInterval(() => void load(false), REFRESH_MS) : null;
    return () => {
      clearInterval(tick);
      if (refresh) clearInterval(refresh);
    };
  }, [live, load]);

  // Soonest next match first; teams that are done go last.
  const teams = useMemo(() => {
    const all = data?.teams ?? [];
    const picked = team ? all.filter((x) => x.team.number === team) : [];
    const nextOf = (x: TeamAtEvent) => x.matches.find((m) => !matchStarted(m));
    return [...(picked.length ? picked : all)].sort((a, b) => {
      const na = nextOf(a);
      const nb = nextOf(b);
      if (!!na !== !!nb) return na ? -1 : 1;
      const ta = new Date(na?.scheduled ?? 0).getTime();
      const tb = new Date(nb?.scheduled ?? 0).getTime();
      return ta - tb || a.team.number.localeCompare(b.team.number, undefined, { numeric: true });
    });
  }, [data, team]);
  const single = team && teams.length === 1 ? teams[0] : null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" asChild>
          <Link href="/school">
            <ArrowLeft className="h-4 w-4" /> {t.events}
          </Link>
        </Button>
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

      {error && !data && <ErrorAlert message={error} size="md" />}
      {!data && !error && <LoadingState size="md" label={t.loadingEvent} />}

      {data && (
        <EventCtx.Provider value={{ program: data.program, seasonId: data.seasonId }}>
          {/* Phone: logo on top, text full width below. */}
          <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-start">
            <ProgramLogo program={data.program} className="h-9 shrink-0 self-start" />
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-semibold leading-snug">{data.event.name}</h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                {live && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                    <LiveDot /> {t.live}
                  </span>
                )}
                <span>{fmtRange(data.event.start, data.event.end, t.locale)}</span>
                {data.event.city && <span>· {data.event.city}</span>}
                <Link
                  href={`/events/${data.event.id}?program=${data.program}&season=${data.seasonId}`}
                  className="text-primary hover:underline"
                >
                  {t.fullEvent}
                </Link>
              </div>
            </div>
          </section>

          {single ? (
            <div className="space-y-3">
              <TeamCard x={single} data={data} now={now} t={t} />
              <Schedule x={single} names={data.teamNames} t={t} />
              <Link href={`/school/${data.event.id}`} className="inline-block text-sm text-primary hover:underline">
                {t.seeAllTeams}
              </Link>
            </div>
          ) : teams.length ? (
            <div className="space-y-3">
              {teams.map((x) => (
                <TeamCard key={x.team.id} x={x} data={data} now={now} t={t} />
              ))}
            </div>
          ) : (
            <EmptyState title={t.noOurTeams} />
          )}
        </EventCtx.Provider>
      )}
    </div>
  );
}

function TeamCard({
  x,
  data,
  now,
  t,
}: {
  x: TeamAtEvent;
  data: SchoolEventDetail;
  now: number;
  t: MonitorText;
}) {
  const { team, rank, matches } = x;
  const next = matches.find((m) => !matchStarted(m)) ?? null;
  const last = [...matches].reverse().find(matchStarted) ?? null;
  const played = matches.filter(matchStarted).length;
  const isIQ = team.program === "VIQRC";
  const self: TeamRef = {
    number: team.number,
    name: team.teamName,
    country: team.country,
    rank: rank?.rank ?? null,
  };

  return (
    <article className="flex flex-col rounded-lg border border-border bg-card">
      <header className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
        <TeamChip team={self} className="text-base" highlight program={team.program} seasonId={data.seasonId} />
      </header>

      <div className="grid gap-2 p-3 md:grid-cols-2">
        {next ? (
          <NextBlock match={next} x={x} names={data.teamNames} now={now} t={t} />
        ) : (
          <div className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
            {matches.length ? t.noMoreMatches : t.scheduleNotOut}
          </div>
        )}
        {last && <LastBlock match={last} teamId={team.id} names={data.teamNames} t={t} />}
      </div>

      {matches.length > 0 && (
        <footer className="mt-auto flex flex-wrap gap-x-4 border-t border-border/60 px-3 py-1.5 text-xs text-muted-foreground">
          <span>
            {t.played} <b className="text-foreground">{played}</b>/{matches.length}
          </span>
          {rank && !isIQ && (
            <span>
              {t.wlt}{" "}
              <b className="text-foreground">
                {rank.wins ?? 0}-{rank.losses ?? 0}-{rank.ties ?? 0}
              </b>
            </span>
          )}
          {rank?.avgPoints != null && (
            <span>
              {t.avg} <b className="text-foreground">{rank.avgPoints.toFixed(1)}</b>
            </span>
          )}
        </footer>
      )}
    </article>
  );
}

function NextBlock({
  match,
  x,
  names,
  now,
  t,
}: {
  match: Match;
  x: TeamAtEvent;
  names: Names;
  now: number;
  t: MonitorText;
}) {
  const ahead = x.ahead;
  const late =
    x.eta && match.scheduled
      ? Math.round((new Date(x.eta).getTime() - new Date(match.scheduled).getTime()) / 60_000)
      : 0;
  const until = fmtUntil(x.eta ?? match.scheduled, now, t);

  return (
    <div
      className={cn(
        "rounded-md border px-3 py-2",
        "state-active",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-xs font-semibold text-muted-foreground">{t.next}</span>
        <span className="font-mono text-base font-bold">{matchLabel(match)}</span>
        {match.field && (
          <span className="inline-flex items-center gap-1 text-sm">
            <MapPin className="h-3.5 w-3.5" /> {match.field}
          </span>
        )}
        <span className="ml-auto">
          {ahead == null ? null : ahead === 0 ? (
            <span className="rounded bg-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground">{t.upNext}</span>
          ) : (
            <span className="text-sm font-semibold">{t.matchesAhead(ahead)}</span>
          )}
        </span>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
        {late >= 3 ? (
          <>
            <span className="text-muted-foreground line-through">{fmtTime(match.scheduled, t.locale)}</span>
            <span className="font-semibold">~{fmtTime(x.eta, t.locale)}</span>
          </>
        ) : (
          <span className="font-semibold">{fmtTime(match.scheduled, t.locale)}</span>
        )}
        {until && <span className="font-semibold text-primary">{until}</span>}
      </div>
      <Teams match={match} teamId={x.team.id} names={names} t={t} />
    </div>
  );
}

function Result({ match, teamId, t }: { match: Match; teamId: number; t: MonitorText }) {
  const side = sideOf(match, teamId);
  const scored = match.scored || match.alliances.some((a) => (a.score ?? 0) > 0);
  if (!scored) return <span className="text-sm text-muted-foreground">{t.waitingScore}</span>;
  if (isCoop(match)) {
    return (
      <span className="font-mono text-lg font-bold">
        {side.ourScore ?? "—"} <span className="text-xs font-normal text-muted-foreground">{t.pts}</span>
      </span>
    );
  }
  const us = side.ourScore ?? 0;
  const them = side.theirScore ?? 0;
  const res = us > them ? "win" : us < them ? "loss" : "tie";
  return (
    <span className="flex items-center gap-1.5">
      <span
        className={cn(
          "rounded px-1.5 text-sm font-bold text-white",
          res === "win" ? "bg-green-600" : res === "loss" ? "bg-alliance-red" : "bg-muted-foreground",
        )}
      >
        {t[res]}
      </span>
      <span className="font-mono text-lg font-bold">
        {us}–{them}
      </span>
    </span>
  );
}

function LastBlock({
  match,
  teamId,
  names,
  t,
}: {
  match: Match;
  teamId: number;
  names: Names;
  t: MonitorText;
}) {
  return (
    <div className="state-past rounded-md border px-3 py-2">
      <div className="flex items-center gap-x-3">
        <span className="text-xs font-semibold text-muted-foreground">{t.last}</span>
        <span className="font-mono text-base font-bold">{matchLabel(match)}</span>
        <span className="ml-auto">
          <Result match={match} teamId={teamId} t={t} />
        </span>
      </div>
      <Teams match={match} teamId={teamId} names={names} t={t} />
    </div>
  );
}

/** IQ: partner. V5: our side (with) + the other side (vs), alliance-coloured. */
function Teams({ match, teamId, names, t }: { match: Match; teamId: number; names: Names; t: MonitorText }) {
  const { program, seasonId } = useContext(EventCtx);
  const side = sideOf(match, teamId);
  if (isCoop(match)) {
    return (
      <Line label={t.partner}>
        {side.partners.length ? (
          side.partners.map((id) => <TeamChip key={id} team={refOf(names, id)} program={program} seasonId={seasonId} />)
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </Line>
    );
  }
  const ours = toAlliance(side.ourColor);
  return (
    <>
      <Line label={t.with}>
        {side.partners.map((id) => (
          <TeamChip key={id} team={refOf(names, id)} program={program} seasonId={seasonId} alliance={ours} />
        ))}
      </Line>
      <Line label={t.vs}>
        {side.opponents.map((id) => (
          <TeamChip key={id} team={refOf(names, id)} program={program} seasonId={seasonId} alliance={otherAlliance(ours)} />
        ))}
      </Line>
    </>
  );
}

/** Label column + chips column: wrapped chips stay aligned under the first. */
function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-1.5 grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-2">
      <span className="pt-1.5 text-xs text-muted-foreground">{label}</span>
      <div className="flex min-w-0 flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** Full match list for one team ("My team" mode). */
function Schedule({ x, names, t }: { x: TeamAtEvent; names: Names; t: MonitorText }) {
  const { program, seasonId } = useContext(EventCtx);
  if (!x.matches.length) return null;
  const nextId = x.matches.find((m) => !matchStarted(m))?.id;
  return (
    <section className="rounded-lg border border-border bg-card">
      <header className="border-b border-border/60 px-3 py-2 text-sm font-semibold">
        {t.allMatches(x.matches.length)}
      </header>
      <ul className="divide-y divide-border/50">
        {x.matches.map((m) => {
          const side = sideOf(m, x.team.id);
          const coop = isCoop(m);
          const ours = toAlliance(side.ourColor);
          return (
            <li
              key={m.id}
              className={cn(
                "flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm",
                m.id === nextId && "state-active",
                matchStarted(m) && "opacity-60 grayscale",
              )}
            >
              <span className="w-14 font-mono font-bold">{matchLabel(m)}</span>
              <span className="w-14 text-muted-foreground">{fmtTime(m.scheduled, t.locale)}</span>
              <span className="w-20 truncate text-muted-foreground">{m.field ?? ""}</span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                {side.partners.map((id) => (
                  <TeamChip key={id} team={refOf(names, id)} program={program} seasonId={seasonId} alliance={coop ? "none" : ours} />
                ))}
                {!coop && <span className="text-xs text-muted-foreground">{t.vs}</span>}
                {side.opponents.map((id) => (
                  <TeamChip key={id} team={refOf(names, id)} program={program} seasonId={seasonId} alliance={otherAlliance(ours)} />
                ))}
              </span>
              <span className="text-right">
                {matchStarted(m) && <Result match={m} teamId={x.team.id} t={t} />}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
