"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Pencil } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { cn } from "@/lib/utils";
import type { ProgramCode } from "@/lib/robotevents/programs";
import { SCHOOL_PROGRAMS, type SchoolEventItem } from "@/lib/school";
import { readLocal, writeLocal } from "@/lib/school-match";
import { useFavoriteEvents } from "@/lib/favorites";
import { eventHref, pickLive } from "@/lib/followed-events";
import { Flag } from "@/components/Flag";
import { DateTile, LiveDot, ProgramTabs } from "./parts";
import { PullToRefresh } from "@/components/PullToRefresh";
import { useSwipe } from "@/hooks/useSwipe";
import { TeamChip } from "@/components/TeamChip";
import { useMonitorText, type MonitorText } from "@/lib/i18n/monitor";

const TAB_KEY = "vex-scout:school-program";

/**
 * Monitor home: events of your FAVORITE teams (live first, then next, past
 * folded), VEX IQ / V5 tabs. Favorites are the one list for the whole app;
 * an event opens the live monitor following those teams (?track=).
 * During an event this address opens it straight away (lib/followed-events).
 */
export function SchoolEventsView({ list: listOnly = false }: { /** ?list=1: stay on the list during an event */ list?: boolean }) {
  const { t } = useMonitorText();
  const { items, mounted, events, loading, reload } = useFavoriteEvents();
  const { settings, ready } = useMonitorSettings();
  const router = useRouter();
  // First run → setup screen (teams + notifications).
  useEffect(() => {
    if (ready && mounted && !settings.onboarded && !items.length)
      router.replace("/teams");
  }, [ready, mounted, settings.onboarded, items.length, router]);
  const openNow = listOnly ? null : pickLive(events);
  const openHref = openNow && eventHref(openNow);
  useEffect(() => {
    if (openHref) router.replace(openHref);
  }, [openHref, router]);
  const [program, setProgram] = useState<ProgramCode>("VIQRC");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const tab = readLocal<ProgramCode>(TAB_KEY);
      if (tab && SCHOOL_PROGRAMS.some((p) => p.program === tab))
        setProgram(tab);
    });
    return () => cancelAnimationFrame(id);
  }, []);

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

  const counts = Object.fromEntries(
    SCHOOL_PROGRAMS.map((p) => [
      p.program,
      events.filter((e) => e.program === p.program && e.timing !== "past")
        .length,
    ]),
  ) as Record<ProgramCode, number>;
  const list = events.filter((e) => e.program === program);

  if (openHref) return <LoadingState size="md" label={t.loadingEvent} />;

  return (
    <PullToRefresh onRefresh={reload}>
      <div className="space-y-3" data-program={program}>
        <AppHeader
          title={t.monitorTitle}
          action={
            <Link
              href="/teams"
              aria-label={t.editTeams}
              className="inline-flex h-10 items-center gap-1 rounded-full px-3 text-sm font-semibold text-primary hover:bg-muted"
            >
              <Pencil className="h-4 w-4" /> {t.editTeams}
            </Link>
          }
        />
        <ProgramTabs value={program} onChange={pick} counts={counts} />

        {mounted && !items.length && (
          <EmptyState
            title={t.noFavorites}
            action={
              <Link
                href="/teams"
                className="text-sm font-semibold text-primary hover:underline"
              >
                {t.pickTeams} →
              </Link>
            }
          />
        )}

        {items.length > 0 && !events.length && loading && (
          <LoadingState size="md" label={t.loadingEvents} />
        )}

        {items.length > 0 &&
          (list.length ? (
            <EventGroups
              events={list}
              t={t}
              collapsePast
              row={(e) => (
                <EventRow
                  key={e.event.id}
                  item={e}
                  href={eventHref(e)}
                  t={t}
                />
              )}
            />
          ) : (
            !loading && <EmptyState title={t.noEvents} />
          ))}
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
    {
      key: "live",
      label: t.liveNow,
      list: events.filter((e) => e.timing === "live"),
    },
    {
      key: "next",
      label: t.nextEvents,
      list: events.filter((e) => e.timing === "upcoming"),
    },
    {
      key: "past",
      label: t.pastEventsTitle,
      list: events.filter((e) => e.timing === "past"),
    },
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
            <h3 className="text-sm font-semibold text-muted-foreground">
              {g.label}
            </h3>
          )}
          {(g.key !== "past" || showPast) && (
            <ul className="space-y-2">{g.list.map(row)}</ul>
          )}
        </section>
      ))}
    </div>
  );
}

/** One event: big date tile, name, place, team chips. Shared
 *  by the monitor home and team search (`href` overrides the link). */
export function EventRow({
  item,
  mine = false,
  href,
  hideTeams = false,
  onOpen,
  plain = false,
  children,
  t,
}: {
  /** Tap handler; returns true when it opened the event itself (no navigation). */
  onOpen?: () => boolean;
  /** White card also when it is over (a page about past events). */
  plain?: boolean;
  /** Extra line under the event, e.g. a team's results there. */
  children?: React.ReactNode;
  /** One-team screens: the chips would repeat that team on every row. */
  hideTeams?: boolean;
  item: SchoolEventItem;
  mine?: boolean;
  href?: string;
  t: MonitorText;
}) {
  const { event, timing, teams } = item;
  return (
    <li data-program={item.program}>
      <Link
        href={
          href ??
          (mine ? `/monitor/${event.id}?mine=1` : `/monitor/${event.id}`)
        }
        onClick={(ev) => {
          if (onOpen?.()) ev.preventDefault();
        }}
        className={cn(
          "block space-y-1.5 px-3.5 py-3 transition-colors",
          timing === "live" && "state-active rounded-lg border-2",
          (timing === "upcoming" || (plain && timing === "past")) && "app-card",
          timing === "past" && !plain && "state-past rounded-lg border",
        )}
      >
        <div className="flex items-center gap-3">
          <DateTile start={event.start} end={event.end} locale={t.locale} muted={timing === "past" && !plain} />
          <div className="min-w-0 flex-1 space-y-1">
            {timing === "live" && (
              <span className="inline-flex items-center gap-1 rounded bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground">
                <LiveDot /> {t.live}
              </span>
            )}
            <div className="line-clamp-2 text-base font-semibold leading-snug">
              {event.name}
            </div>
            <div className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
              <Flag country={event.country} />
              <span className="truncate">
                {[event.city, event.country].filter(Boolean).join(", ")}
              </span>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
        </div>
        {/* Full card width (not beside the chevron) so two chips fit one line. */}
        {!hideTeams && <div className="flex flex-wrap gap-1">
          {teams.map((x) => (
            <TeamChip
              key={x.id}
              team={{ number: x.number, name: x.teamName, country: x.country }}
              maxName={10}
              className="gap-1 px-1.5"
            />
          ))}
        </div>}
        {children}
      </Link>
    </li>
  );
}
