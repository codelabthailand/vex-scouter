"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AllTeamsView, AwardsView, BracketView, FinalsView, MatchesView, RankTable, SkillsTable, TimeView } from "./event-tabs";
import { ExcellenceView } from "./ExcellenceView";
import { AppHeader } from "@/components/AppHeader";
import { CalendarDays, RefreshCw } from "lucide-react";
import { EVENT_LIST_HREF, eventHref, rememberEvent, useFollowedEvents } from "@/lib/followed-events";
import { Flag } from "@/components/Flag";
import { ChevronDown, ChevronRight, Clock, LayoutGrid } from "lucide-react";
import { teamScreenHref } from "@/components/TeamStats";
import { cn } from "@/lib/utils";
import { EventStats, MatchList, MatchScope, NextFacts, PlayedRow, PredictLine, Teams } from "./match-parts";
import { eventCacheKey, useEventScope } from "./event-scope";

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
  back,
}: {
  /** Where it was opened from, when that is not the event list (results page). */
  back?: string;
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
  // "Our teams" has two views (owner): team cards, or every upcoming match by time.
  const [view, setView] = useState<OurView>(() => (initialTab === "time" ? "time" : "cards"));
  // Keep the open tab in the URL (replace, no history entry) so back from a
  // team screen lands on the same tab, e.g. Ranking.
  useEffect(() => {
    const u = new URL(window.location.href);
    const want = tab === "teams" ? (view === "time" ? "time" : null) : tab;
    if (u.searchParams.get("tab") === want) return;
    if (want) u.searchParams.set("tab", want);
    else u.searchParams.delete("tab");
    window.history.replaceState(window.history.state, "", u.pathname + u.search);
  }, [tab, view]);
  const { t } = useMonitorText();
  const cacheKey = eventCacheKey(eventId, track);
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
  // One of my live events: the Events tab keeps opening it until it is over.
  const router = useRouter();
  const followed = useFollowedEvents();
  const liveEvents = followed.filter((e) => e.timing === "live");
  const mine = liveEvents.some((e) => e.event.id === eventId);
  useEffect(() => {
    if (mine) rememberEvent(eventId);
  }, [mine, eventId]);
  // Excellence contenders are read as "right now": opening them asks for new numbers at once.
  const pickTab = (next: EventTab) => {
    setTab(next);
    if (next === "excellence" && live) void load(true);
  };
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    // fresh: the server re-fetches parts older than 15 s right away (one lock per
    // part, so many viewers ≠ many upstream calls). Without it the poll got the
    // old snapshot and only triggered a background refresh → scores a round late.
    const refresh = live ? setInterval(() => void load(true), REFRESH_MS) : null;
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
  // Win chance on upcoming matches (lib/predict), from every match of the event.
  const scope = useEventScope(data);

  return (
    <PullToRefresh onRefresh={() => load(true)}>
    <div className="space-y-3" data-program={data?.program}>
      <AppHeader
        back={back ?? EVENT_LIST_HREF}
        action={
          mine && (
            <Link href={EVENT_LIST_HREF} className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-muted">
              <CalendarDays className="h-4 w-4" /> {t.otherEventsShort}
            </Link>
          )
        }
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
              {/* No room for the place next to the "other events" button. */}
              {!mine && (data.event.city || data.event.country) && (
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

      {/* Two events on the same days (IQ + V5): switch without the list. */}
      {mine && liveEvents.length > 1 && (
        <FilterPills
          value={eventId}
          onChange={(id) => {
            const e = liveEvents.find((x) => x.event.id === id);
            if (e && id !== eventId) router.replace(eventHref(e));
          }}
          options={liveEvents.map((e) => ({
            value: e.event.id,
            label: (
              <span className="inline-flex items-center gap-2">
                <ProgramLogo program={e.program} className="h-6" />
                {[...new Set(e.teams.map((x) => t.grade(x.grade)))].filter(Boolean).join(" · ")}
              </span>
            ),
          }))}
        />
      )}

      {error && !data && <ErrorAlert message={error} size="md" />}
      {!data && !error && <LoadingState size="md" label={t.loadingEvent} />}

      {data && (
        <MatchScope.Provider value={scope}>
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

          {!single && <EventTabs value={tab} onChange={pickTab} t={t} bracket={data.program === "V5RC"} />}

          {!single && tab === "teams" && (
            <div className="flex items-center gap-2">
              {(data.teams.length ?? 0) > 1 && (
                <QuickFilter
                  teams={data.teams.map((x) => x.team.number).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))}
                  value={quick}
                  onChange={setQuick}
                  allLabel={t.all}
                  className="mx-0 min-w-0 flex-1 px-0"
                />
              )}
              <ViewToggle value={view} onChange={setView} t={t} />
            </div>
          )}

          {!single && tab === "teams" && view === "time" ? (
            <TimeView teams={teams} data={data} t={t} />
          ) : !single && tab === "matches" ? (
            <MatchesView data={data} ourIds={ourIds} t={t} />
          ) : !single && tab === "bracket" ? (
            data.program === "VIQRC" ? (
              <FinalsView data={data} ourIds={ourIds} t={t} />
            ) : (
              <BracketView data={data} ourIds={ourIds} t={t} />
            )
          ) : !single && tab === "allteams" ? (
            <AllTeamsView data={data} ourIds={ourIds} t={t} />
          ) : !single && tab === "awards" ? (
            <AwardsView data={data} ourIds={ourIds} t={t} onExcellence={() => pickTab("excellence")} />
          ) : !single && tab === "excellence" ? (
            <ExcellenceView data={data} ourIds={ourIds} t={t} />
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

/** One team at a live event: rank, next match, last result. Event screen and home. */
export function TeamCard({
  x,
  data,
  now,
  t,
  back,
}: {
  /** Where the team screen goes back to (default: this event). */
  back?: string;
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
    <article className="accent-card flex flex-col overflow-hidden">
      {/* Whole header = one tap target → the team screen. */}
      <Link
        href={teamScreenHref({ number: team.number, program: team.program, seasonId: data.seasonId, eventId: data.event.id }, back)}
        className="accent-head flex items-center gap-2 px-3 py-2 transition-[filter] hover:brightness-110"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          <TeamChip team={self} variant="plain" size="lg" />
          <EventStats matches={matches} teamId={team.id} skills={x.skills} t={t} compact />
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
            <PredictLine match={next} t={t} />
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
  className,
}: {
  teams: string[];
  value: string | null;
  onChange: (v: string | null) => void;
  allLabel: string;
  className?: string;
}) {
  return (
    <FilterPills<string | null>
      className={className}
      options={[{ value: null, label: allLabel }, ...teams.map((n) => ({ value: n, label: n, mono: true }))]}
      value={value}
      onChange={onChange}
    />
  );
}

const EVENT_TABS = ["teams", "matches", "bracket", "rank", "skills", "allteams", "awards", "excellence"] as const;
type OurView = "cards" | "time";

/** Icon switch for the "Our teams" tab: team cards ↔ upcoming matches by time. */
function ViewToggle({ value, onChange, t }: { value: OurView; onChange: (v: OurView) => void; t: MonitorText }) {
  const opts: [OurView, React.ComponentType<{ className?: string }>, string][] = [
    ["cards", LayoutGrid, t.viewCards],
    ["time", Clock, t.viewTime],
  ];
  return (
    <div className="ml-auto flex shrink-0 gap-0.5 app-card p-0.5">
      {opts.map(([k, Icon, label]) => (
        <button
          key={k}
          type="button"
          aria-label={label}
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={cn(
            "flex h-8 w-9 items-center justify-center rounded-md",
            value === k ? "filter-on" : "text-muted-foreground",
          )}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );
}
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
  // Owner: one row, no wasted space — 3 everyday tabs + a 4th slot that opens
  // the rest; when one of those is picked the slot shows its name, active.
  const main: [EventTab, string][] = [
    ["teams", t.tabTeams],
    ["matches", t.tabMatches],
    ["rank", t.tabRank],
  ];
  const more: [EventTab, string][] = [
    ["skills", t.tabSkills],
    // Same slot, program-specific: V5 elimination bracket / IQ teamwork finals.
    ["bracket", bracket ? t.tabBracket : t.tabFinals],
    ["allteams", t.tabAllTeams],
    ["awards", t.tabAwards],
    ["excellence", t.exTitle],
  ];
  const picked = more.find(([k]) => k === value);
  return (
    <div className="seg-row">
      {main.map(([k, label]) => (
        <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k} data-on={value === k} className="seg-tab">
          <span className="truncate">{label}</span>
        </button>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger data-on={!!picked} className="seg-tab">
          <span className="truncate">{picked ? picked[1] : t.tabMore}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={6}>
          {more.map(([k, label]) => (
            <DropdownMenuItem key={k} active={value === k} onSelect={() => onChange(k)}>
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
