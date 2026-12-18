"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { ProfileResult, type ProfileData } from "@/components/TeamProfileView";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { EventStats, MatchList, MatchScope } from "@/components/school/match-parts";
import { cn } from "@/lib/utils";
import { useSwipe } from "@/hooks/useSwipe";
import { useMonitorText } from "@/lib/i18n/monitor";
import type { Match } from "@/lib/robotevents/schemas";

/*
 * Central "open a team's stats" — any TeamChip given a program calls
 * openTeam(). The dialog keeps a stack: tapping another team inside pushes,
 * Back / swipe right pops (app-style). With an event it opens on
 * "This event" (every match there, W/L, scores) next to the season profile.
 * Mounted once in the root layout.
 */

export type TeamStatsTarget = {
  number: string;
  program: string; // VIQRC | V5RC | …
  seasonId?: number | null;
  eventId?: number;
  eventName?: string;
  /** Team refs at the event (flags, ranks) for the match list. */
  names?: Record<string, TeamRef>;
};

const Ctx = createContext<((t: TeamStatsTarget) => void) | null>(null);

/** Returns openTeam(), or null outside the provider (chips then stay plain). */
export function useOpenTeamStats() {
  return useContext(Ctx);
}

export function TeamStatsProvider({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = useState<TeamStatsTarget[]>([]);
  const open = useCallback(
    (t: TeamStatsTarget) =>
      setStack((s) => (s.at(-1)?.number === t.number && s.at(-1)?.program === t.program ? s : [...s, t])),
    [],
  );
  return (
    <Ctx.Provider value={open}>
      {children}
      <TeamStatsDialog
        stack={stack}
        onBack={() => setStack((s) => s.slice(0, -1))}
        onClose={() => setStack([])}
      />
    </Ctx.Provider>
  );
}

type Profile = { data: ProfileData } | { error: string };
type EventMatches =
  | {
      teamId: number;
      matches: Match[];
      teamInfo: Record<string, TeamRef>;
      skills: { total: number; attempts: number } | null;
    }
  | { error: string };

// Module caches spare refetches when reopening; results also live in state
// (React Compiler memoises reads of a plain Map).
const profileCache = new Map<string, Profile>();
const eventCache = new Map<string, EventMatches>();

function TeamStatsDialog({
  stack,
  onBack,
  onClose,
}: {
  stack: TeamStatsTarget[];
  onBack: () => void;
  onClose: () => void;
}) {
  const { t } = useMonitorText();
  const target = stack.at(-1) ?? null;
  const [tab, setTab] = useState<"event" | "season">("event");
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [events, setEvents] = useState<Record<string, EventMatches>>({});
  const bodyRef = useRef<HTMLDivElement>(null);

  const pKey = target ? `${target.program}:${target.number}:${target.seasonId ?? ""}` : null;
  const eKey = target?.eventId ? `${target.eventId}:${target.program}:${target.number}` : null;
  const showEvent = !!eKey && tab === "event";

  // New team on the stack → start on "this event" when there is one.
  const targetId = target ? `${stack.length}:${target.number}` : "";
  const [shownFor, setShownFor] = useState("");
  if (targetId !== shownFor) {
    setShownFor(targetId);
    setTab("event");
  }

  useEffect(() => {
    if (!target || !pKey || showEvent || profileCache.has(pKey)) return;
    const qs = new URLSearchParams({ team: target.number, program: target.program });
    if (target.seasonId) qs.set("season", String(target.seasonId));
    fetch(`/api/team-profile?${qs.toString()}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to load team");
        const v: Profile = { data: j as ProfileData };
        profileCache.set(pKey, v);
        setProfiles((m) => ({ ...m, [pKey]: v }));
      })
      .catch((e) => setProfiles((m) => ({ ...m, [pKey]: { error: (e as Error).message } })));
  }, [target, pKey, showEvent]);

  useEffect(() => {
    if (!target?.eventId || !eKey || !showEvent || eventCache.has(eKey)) return;
    const qs = new URLSearchParams({ team: target.number, program: target.program });
    fetch(`/api/events/${target.eventId}/team-matches?${qs.toString()}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to load matches");
        eventCache.set(eKey, j as EventMatches);
        setEvents((m) => ({ ...m, [eKey]: j as EventMatches }));
      })
      .catch((e) => setEvents((m) => ({ ...m, [eKey]: { error: (e as Error).message } })));
  }, [target, eKey, showEvent]);

  // Swipe right anywhere in the dialog = back (or close at the first team).
  useSwipe({ onRight: () => (stack.length > 1 ? onBack() : onClose()) }, { target: bodyRef, enabled: !!target });

  const profile = pKey ? (profiles[pKey] ?? profileCache.get(pKey)) : undefined;
  const ev = eKey ? (events[eKey] ?? eventCache.get(eKey)) : undefined;

  // Event roster (flags, names) + the opener's refs (ranks) — one lookup map.
  const allNames: Record<string, TeamRef> = {
    ...(ev && !("error" in ev) ? ev.teamInfo : {}),
    ...(target?.names ?? {}),
  };
  const self: TeamRef | null = target
    ? { ...Object.values(allNames).find((n) => n.number === target.number), number: target.number }
    : null;

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <div ref={bodyRef} className="min-w-0 space-y-3">
          <DialogTitle className="sr-only">{target?.number ?? "Team"}</DialogTitle>

          <div className="flex items-center gap-2 pr-8">
            {stack.length > 1 && (
              <button
                type="button"
                onClick={onBack}
                aria-label={t.back}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            {self && <TeamChip team={self} className="text-base" highlight />}
          </div>

          {eKey && (
            <div className="grid grid-cols-2 rounded-lg border border-border bg-card p-1">
              {(
                [
                  ["event", t.thisEvent],
                  ["season", t.wholeSeason],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium",
                    tab === k ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {showEvent && target ? (
            !ev ? (
              <LoadingState size="md" label={t.loading} />
            ) : "error" in ev ? (
              <ErrorAlert message={ev.error} size="md" />
            ) : (
              <MatchScope.Provider
                value={{
                  program: target.program,
                  seasonId: target.seasonId ?? undefined,
                  eventId: target.eventId,
                  eventName: target.eventName,
                  names: allNames,
                }}
              >
                {target.eventName && <div className="text-sm text-muted-foreground">{target.eventName}</div>}
                {ev.matches.length ? (
                  <>
                    <EventStats matches={ev.matches} teamId={ev.teamId} skills={ev.skills} t={t} />
                    <MatchList matches={sortMatches(ev.matches)} teamId={ev.teamId} t={t} />
                  </>
                ) : (
                  <div className="py-8 text-center text-sm text-muted-foreground">{t.noMatchesYet}</div>
                )}
              </MatchScope.Provider>
            )
          ) : !profile ? (
            <LoadingState size="md" label={t.loading} />
          ) : "error" in profile ? (
            <ErrorAlert message={profile.error} size="md" />
          ) : (
            <ProfileResult data={profile.data} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function sortMatches(ms: Match[]): Match[] {
  return [...ms].sort(
    (a, b) =>
      new Date(a.scheduled ?? 0).getTime() - new Date(b.scheduled ?? 0).getTime() ||
      a.round - b.round ||
      (a.instance ?? 0) - (b.instance ?? 0) ||
      a.matchnum - b.matchnum,
  );
}
