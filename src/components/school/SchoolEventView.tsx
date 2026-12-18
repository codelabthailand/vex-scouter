"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { FilterPills } from "@/components/ui/filter-pills";
import { useMonitorText, type MonitorText } from "@/lib/i18n/monitor";
import type { SchoolEventDetail, TeamAtEvent } from "@/lib/school";
import {
  fmtRange,
  fmtTime,
  matchStarted,
  readLocal,
  writeLocal,
} from "@/lib/school-match";
import { LiveDot, ProgramLogo } from "./parts";
import { PullToRefresh } from "@/components/PullToRefresh";
import { AllTeamsView, AwardsView, BracketView, MatchesView, RankTable, SkillsTable, TimeView } from "./event-tabs";
import { AppHeader } from "@/components/AppHeader";
import { RefreshCw } from "lucide-react";
import { Flag } from "@/components/Flag";
import { ChevronRight } from "lucide-react";
import { teamScreenHref } from "@/components/TeamStats";
import { cn } from "@/lib/utils";
import { EventStats, MatchList, MatchScope, NextFacts, PlayedRow, Teams } from "./match-parts";

const REFRESH_MS = 30_000;



/**
 * Step 2 of the coach monitor: our teams at one event.
 * Per division: which match the field is on + how far behind schedule.
 * Per team: NEXT (queue position, ETA, field, partner / opponents) and LAST.
 * `team` set = "My team" mode: that team only + its full schedule.
 * Fresh fetch on open, then every 30 s while the event is live.
 */
export function SchoolEventView({
  eventId,
  team,
  track = [],
  initialTab = null,
}: {
  eventId: number;
  team: string | null;
  /** ?tab= — open on that section (e.g. "matches" from a team's "whole event" link). */
  initialTab?: string | null;
  /** Team numbers to follow (favorites / a searched team). Empty = school. */
  track?: string[];
}) {
  const trackQs = track.length ? `track=${track.map(encodeURIComponent).join(",")}` : "";
  // Quick filter: one of our teams at this event, or all (null).
  const [quick, setQuick] = useState<string | null>(null);
  const [tab, setTab] = useState<EventTab>(() =>
    (EVENT_TABS as readonly string[]).includes(initialTab ?? "") ? (initialTab as EventTab) : "teams",
  );
  const { t } = useMonitorText();
  const cacheKey = `vex-scout:school-event:${eventId}:${track.join(",")}`;
  const [data, setData] = useState<SchoolEventDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, setLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(
    async (fresh: boolean) => {
      setLoading(true);
      try {
        const qs = [fresh ? "fresh=1" : "", trackQs].filter(Boolean).join("&");
        const r = await fetch(`/api/school/events/${eventId}${qs ? `?${qs}` : ""}`, {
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
    [eventId, cacheKey, trackQs],
  );

  useEffect(() => {
    const cached = readLocal<SchoolEventDetail>(cacheKey);
    if (cached) setData(cached);
    // Server decides by data age (live: seconds; finished: a day).
    void load(false);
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
    const base = picked.length ? picked : all;
    const quickList = quick ? base.filter((x) => x.team.number === quick) : [];
    return [...(quickList.length ? quickList : base)].sort((a, b) => {
      const na = nextOf(a);
      const nb = nextOf(b);
      if (!!na !== !!nb) return na ? -1 : 1;
      const ta = new Date(na?.scheduled ?? 0).getTime();
      const tb = new Date(nb?.scheduled ?? 0).getTime();
      return ta - tb || a.team.number.localeCompare(b.team.number, undefined, { numeric: true });
    });
  }, [data, team, quick]);
  const single = team && teams.length === 1 ? teams[0] : null;
  const ourIds = useMemo(() => new Set((data?.teams ?? []).map((x) => x.team.id)), [data]);

  return (
    <PullToRefresh onRefresh={() => load(true)}>
    <div className="space-y-3" data-program={data?.program}>
      <AppHeader
        back="/monitor"
        title={data?.event.name ?? t.loadingEvent}
        subtitle={
          data && (
            <span className="inline-flex items-center gap-1.5">
              {live && (
                <span className="inline-flex items-center gap-1 font-semibold text-primary">
                  <LiveDot /> {t.live}
                </span>
              )}
              {fmtRange(data.event.start, data.event.end, t.locale)}
              {(data.event.city || data.event.country) && (
                <>
                  {" · "}
                  <Flag country={data.event.country} className="h-3 w-[1.125rem]" />
                  {data.event.city && ` ${data.event.city}`}
                </>
              )}
            </span>
          )
        }
      />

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
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <ProgramLogo program={data.program} className="h-6" />
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              {t.updated} {fmtTime(new Date(data.generatedAt).toISOString(), t.locale)}
              {/* Mouse devices can't pull to refresh → a small button instead. */}
              <button
                type="button"
                onClick={() => void load(true)}
                aria-label={t.refresh}
                className="hidden rounded p-0.5 text-primary [@media(hover:hover)]:inline-flex"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </span>
            {/* Field progress: matches started / scheduled, per division. */}
            {data.divisions
              .filter((d) => d.total > 0)
              .map((d, i, all) => (
                <span key={d.id} className="whitespace-nowrap">
                  {all.length > 1 ? `${d.name.replace(/^Division\s*/i, "Div ")} ` : `${t.matchesLabel} `}
                  <b className="fact text-foreground">
                    {d.done}/{d.total}
                  </b>
                </span>
              ))}
          </div>

          {!single && <EventTabs value={tab} onChange={setTab} t={t} bracket={data.program === "V5RC"} />}

          {!single && (tab === "teams" || tab === "time") && (data.teams.length ?? 0) > 1 && (
            <QuickFilter
              teams={data.teams.map((x) => x.team.number).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))}
              value={quick}
              onChange={setQuick}
              allLabel={t.all}
            />
          )}

          {!single && tab === "time" ? (
            <TimeView teams={teams} data={data} t={t} />
          ) : !single && tab === "matches" ? (
            <MatchesView data={data} ourIds={ourIds} t={t} />
          ) : !single && tab === "bracket" ? (
            <BracketView data={data} ourIds={ourIds} t={t} />
          ) : !single && tab === "allteams" ? (
            <AllTeamsView data={data} ourIds={ourIds} t={t} />
          ) : !single && tab === "awards" ? (
            <AwardsView data={data} ourIds={ourIds} t={t} />
          ) : !single && tab === "rank" ? (
            <RankTable data={data} ourIds={ourIds} t={t} />
          ) : !single && tab === "skills" ? (
            <SkillsTable data={data} ourIds={ourIds} t={t} />
          ) : single ? (
            <div className="space-y-3">
              <TeamCard x={single} data={data} now={now} t={t} />
              <MatchList
                matches={single.matches}
                teamId={single.team.id}
                t={t}
                title={t.allMatches(single.matches.length)}
                queue={single.ahead != null ? { ahead: single.ahead, eta: single.eta, nowLabel: single.nowLabel } : null}
              />
              <Link href={`/monitor/${data.event.id}`} className="inline-block text-sm text-primary hover:underline">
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
    </PullToRefresh>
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
    record: team.program === "V5RC" && rank ? { w: rank.wins ?? 0, l: rank.losses ?? 0, t: rank.ties ?? 0 } : null,
    avg: team.program === "VIQRC" ? (rank?.avgPoints ?? null) : null,
  };

  return (
    <article className="accent-card flex flex-col overflow-hidden rounded-lg border bg-card">
      {/* Whole header = one tap target → the team screen. */}
      <Link
        href={teamScreenHref({ number: team.number, program: team.program, seasonId: data.seasonId, eventId: data.event.id })}
        className="accent-head flex items-center gap-2 px-3 py-2 transition-[filter] hover:brightness-110"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          <TeamChip team={self} className="text-base" variant="plain" />
          <EventStats matches={matches} teamId={team.id} skills={x.skills} t={t} />
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>

      {/* No boxes inside the card (owner: card-in-card eats phone width):
          next match sits on the card, latest = the compact played row. */}
      <div className="space-y-3 px-3 py-2.5">
        {next ? (
          <div>
            <NextFacts
              match={next}
              queue={x.ahead != null ? { ahead: x.ahead, eta: x.eta, nowLabel: x.nowLabel } : null}
              now={now}
              t={t}
            />
            <Teams match={next} teamId={team.id} t={t} />
          </div>
        ) : (
          <div className="text-sm text-muted-foreground">{matches.length ? t.noMoreMatches : t.scheduleNotOut}</div>
        )}
        {last && (
          <div className="space-y-1">
            <div className="text-xs font-semibold text-muted-foreground">{t.last}</div>
            <PlayedRow m={last} teamId={team.id} t={t} />
          </div>
        )}
      </div>
    </article>
  );
}

/** Quick filter chips: All + each of our team numbers (horizontal scroll). */
function QuickFilter({
  teams,
  value,
  onChange,
  allLabel,
}: {
  teams: string[];
  value: string | null;
  onChange: (v: string | null) => void;
  allLabel: string;
}) {
  return (
    <FilterPills<string | null>
      options={[{ value: null, label: allLabel }, ...teams.map((n) => ({ value: n, label: n, mono: true }))]}
      value={value}
      onChange={onChange}
    />
  );
}

const EVENT_TABS = ["teams", "time", "matches", "bracket", "rank", "skills", "allteams", "awards"] as const;
type EventTab = (typeof EVENT_TABS)[number];

/** The event screen's sections (VEX Via style); scrolls sideways on a phone. */
function EventTabs({
  value,
  onChange,
  t,
  bracket,
}: {
  value: EventTab;
  onChange: (v: EventTab) => void;
  t: MonitorText;
  /** V5 only — IQ finals are teamwork, no bracket. */
  bracket: boolean;
}) {
  const tabs: [EventTab, string][] = [
    ["teams", t.tabTeams],
    ["time", t.tabTime],
    ["matches", t.tabMatches],
    ...(bracket ? ([["bracket", t.tabBracket]] as [EventTab, string][]) : []),
    ["rank", t.tabRank],
    ["skills", t.tabSkills],
    ["allteams", t.tabAllTeams],
    ["awards", t.tabAwards],
  ];
  return (
    // Two rows of four (owner): every tab visible — a sideways-scrolling bar hid Awards.
    <div className="grid grid-cols-4 gap-1 rounded-lg border border-border bg-card p-1">
      {tabs.map(([k, label]) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={cn(
            "truncate rounded-md px-1 py-1.5 text-sm font-medium",
            value === k ? "bg-primary text-primary-foreground" : "text-muted-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
