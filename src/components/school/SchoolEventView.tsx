"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, Hourglass, MapPin, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { cn } from "@/lib/utils";
import { useMonitorText, type MonitorText } from "@/lib/i18n/monitor";
import type { Match } from "@/lib/robotevents/schemas";
import type { SchoolEventDetail, TeamAtEvent } from "@/lib/school";
import {
  fmtRange,
  fmtTime,
  fmtUntil,
  matchLabel,
  matchStarted,
  readLocal,
  writeLocal,
} from "@/lib/school-match";
import { LiveDot, ProgramLogo } from "./parts";
import { EventStats, MatchList, MatchScope, Result, Teams } from "./match-parts";
import { useSwipe } from "@/hooks/useSwipe";

const REFRESH_MS = 30_000;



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
  const router = useRouter();
  // App-style: swipe in from the left edge = back to the event list.
  useSwipe({ onRight: () => router.push("/school") }, { edge: true });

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
        <MatchScope.Provider
          value={{
            program: data.program,
            seasonId: data.seasonId,
            eventId: data.event.id,
            eventName: data.event.name,
            names: data.teamNames,
          }}
        >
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
              <MatchList matches={single.matches} teamId={single.team.id} t={t} title={t.allMatches(single.matches.length)} />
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
        </MatchScope.Provider>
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
  const self: TeamRef = {
    number: team.number,
    name: team.teamName,
    country: team.country,
    rank: rank?.rank ?? null,
  };

  return (
    <article className="flex flex-col rounded-lg border border-border bg-card">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border/60 px-3 py-2">
        <TeamChip
          team={self}
          className="text-base"
          highlight
          program={team.program}
          seasonId={data.seasonId}
          eventId={data.event.id}
          eventName={data.event.name}
          eventNames={data.teamNames}
        />
        <EventStats matches={matches} teamId={team.id} skills={x.skills} t={t} />
      </header>

      <div className="space-y-2 p-3">
        {next ? (
          <NextBlock match={next} x={x} now={now} t={t} />
        ) : (
          <div className="rounded-md bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
            {matches.length ? t.noMoreMatches : t.scheduleNotOut}
          </div>
        )}
        {last && <LastBlock match={last} teamId={team.id} t={t} />}
      </div>

    </article>
  );
}

function NextBlock({
  match,
  x,
  now,
  t,
}: {
  match: Match;
  x: TeamAtEvent;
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
      {/* One row of icon facts: match · time · field · queue. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-mono text-lg font-bold">{matchLabel(match)}</span>
        <span className="inline-flex items-center gap-1" aria-label={t.next}>
          <Clock className="h-5 w-5 text-primary" />
          {late >= 3 && (
            <span className="text-sm text-muted-foreground line-through">{fmtTime(match.scheduled, t.locale)}</span>
          )}
          <span className="font-mono text-lg font-bold">
            {late >= 3 ? "~" : ""}
            {fmtTime(late >= 3 ? x.eta : match.scheduled, t.locale)}
          </span>
        </span>
        {match.field && (
          <span className="inline-flex items-center gap-1 font-semibold">
            <MapPin className="h-5 w-5 text-primary" /> {match.field}
          </span>
        )}
        {ahead != null &&
          (ahead === 0 ? (
            <span className="rounded bg-primary px-1.5 py-0.5 text-sm font-bold text-primary-foreground">
              {t.upNext}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold">
              <Hourglass className="h-5 w-5 text-primary" /> {t.matchesAhead(ahead)}
            </span>
          ))}
        {until && <span className="font-semibold text-primary">{until}</span>}
      </div>
      <Teams match={match} teamId={x.team.id} t={t} />
    </div>
  );
}

function LastBlock({
  match,
  teamId,
  t,
}: {
  match: Match;
  teamId: number;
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
      <Teams match={match} teamId={teamId} t={t} />
    </div>
  );
}

