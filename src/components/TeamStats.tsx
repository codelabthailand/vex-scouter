"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { ProfileResult, type ProfileData } from "@/components/TeamProfileResult";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { EventStats, MatchList, MatchScope } from "@/components/school/match-parts";
import type { PredictModels } from "@/lib/predict";
import { useSwipe } from "@/hooks/useSwipe";
import { useMonitorText } from "@/lib/i18n/monitor";
import type { Match } from "@/lib/robotevents/schemas";
import { playOrder } from "@/lib/school-match";

/*
 * Central "open a team's stats".
 *   • In an event (coach monitor): navigate to the team SCREEN
 *     /monitor/<event>/team/<number> — real back / swipe-back, title = team.
 *   • Anywhere else: the dialog (stack; back / swipe right pops).
 * Both render <TeamStatsBody>: "This event" (every match, W/L, queue/ETA)
 * and "Season" (profile). Mounted once in the root layout.
 */

export type TeamStatsTarget = {
  number: string;
  program: string; // VIQRC | V5RC | …
  seasonId?: number | null;
  eventId?: number;
  eventName?: string;
  /** Team refs at the event (flags, ranks, W/L/T) for the match list. */
  names?: Record<string, TeamRef>;
};

const Ctx = createContext<((t: TeamStatsTarget) => void) | null>(null);

/** Returns openTeam(), or null outside the provider (chips then stay plain). */
export function useOpenTeamStats() {
  return useContext(Ctx);
}

/** `back` = the screen the user came from (Teams search, Favorites); default = the event. */
export function teamScreenHref(t: TeamStatsTarget, back?: string): string {
  const qs = new URLSearchParams({ program: t.program });
  if (t.seasonId) qs.set("season", String(t.seasonId));
  if (back) qs.set("back", back);
  return `/monitor/${t.eventId}/team/${encodeURIComponent(t.number)}?${qs.toString()}`;
}

/**
 * Back target for a team opened from the screen we're on (owner: back must
 * return to the exact screen — same followed teams, same tab — never to an
 * event that "follows" the tapped team, which then showed a stranger's team
 * as ours). Event screen → itself; team screen → its own back (one level up,
 * so URLs don't nest). Anything else → the team screen's default.
 */
function backFromHere(): string | undefined {
  const { pathname, search } = window.location;
  if (/^\/monitor\/\d+$/.test(pathname)) return pathname + search;
  if (/^\/monitor\/\d+\/team\//.test(pathname)) return new URLSearchParams(search).get("back") ?? undefined;
  return undefined;
}

export function TeamStatsProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [stack, setStack] = useState<TeamStatsTarget[]>([]);
  const open = useCallback(
    (t: TeamStatsTarget) => {
      if (t.eventId) {
        router.push(teamScreenHref(t, backFromHere()));
        return;
      }
      setStack((s) => (s.at(-1)?.number === t.number && s.at(-1)?.program === t.program ? s : [...s, t]));
    },
    [router],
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
      /** lib/predict models (absent in responses cached before it existed). */
      predict?: PredictModels;
      skills: {
        total: number;
        driver: number | null;
        programming: number | null;
        driverAttempts: number;
        programmingAttempts: number;
      } | null;
      queue: { matchId: number; ahead: number; eta: string | null; nowLabel: string | null } | null;
    }
  | { error: string };

// Module caches spare refetches; results also live in component state
// (React Compiler memoises reads of a plain Map).
const profileCache = new Map<string, Profile>();
const eventCache = new Map<string, EventMatches>();

/** Drop cached stats of one team (pull-to-refresh on the team screen). */
export function clearTeamStatsCache(t: TeamStatsTarget) {
  profileCache.delete(`${t.program}:${t.number}:${t.seasonId ?? ""}`);
  if (t.eventId) eventCache.delete(`${t.eventId}:${t.program}:${t.number}`);
}

/** The team's own ref (flag, name, rank, W/L/T) from the event roster. */
/** Cached snapshot per team, fresh data on top — a fresh null never erases a value. */
export function mergeRefs(
  cached?: Record<string, TeamRef>,
  fresh?: Record<string, TeamRef>,
): Record<string, TeamRef> {
  const out: Record<string, TeamRef> = { ...(cached ?? {}) };
  for (const [id, ref] of Object.entries(fresh ?? {})) {
    const set = Object.fromEntries(Object.entries(ref).filter(([, v]) => v != null));
    out[id] = { ...out[id], ...set } as TeamRef;
  }
  return out;
}

export function selfRef(target: TeamStatsTarget, extra?: Record<string, TeamRef>): TeamRef {
  const all = mergeRefs(target.names, extra);
  return { ...Object.values(all).find((n) => n.number === target.number), number: target.number };
}

/** Tabs "This event" / "Season" + their content. Shared by dialog and screen. */
export function TeamStatsBody({
  target,
  onRoster,
  onLeave,
}: {
  target: TeamStatsTarget;
  /** Another event of the team was opened (the dialog closes itself). */
  onLeave?: () => void;
  /** Receives the event roster once loaded (header chip flag/name). */
  onRoster?: (names: Record<string, TeamRef>) => void;
}) {
  const { t } = useMonitorText();
  const [tab, setTab] = useState<"event" | "season">(target.eventId ? "event" : "season");
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [events, setEvents] = useState<Record<string, EventMatches>>({});

  const pKey = `${target.program}:${target.number}:${target.seasonId ?? ""}`;
  const eKey = target.eventId ? `${target.eventId}:${target.program}:${target.number}` : null;
  const showEvent = !!eKey && tab === "event";

  useEffect(() => {
    if (showEvent || profileCache.has(pKey)) return;
    const qs = new URLSearchParams({ team: target.number, program: target.program });
    if (target.seasonId) qs.set("season", String(target.seasonId));
    fetch(`/api/team-profile?${qs.toString()}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to load team");
        const v: Profile = { data: j as ProfileData };
        if (!v.data.partial) profileCache.set(pKey, v);
        setProfiles((m) => ({ ...m, [pKey]: v }));
      })
      .catch((e) => setProfiles((m) => ({ ...m, [pKey]: { error: (e as Error).message } })));
  }, [target, pKey, showEvent]);

  useEffect(() => {
    if (!target.eventId || !eKey || !showEvent) return;
    // Roster (header rank/record) is fresh data; selfRef layers it over the cached snapshot.
    const hit = eventCache.get(eKey);
    if (hit) {
      if ("teamInfo" in hit) onRoster?.(hit.teamInfo);
      return;
    }
    const qs = new URLSearchParams({ team: target.number, program: target.program });
    fetch(`/api/events/${target.eventId}/team-matches?${qs.toString()}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to load matches");
        eventCache.set(eKey, j as EventMatches);
        setEvents((m) => ({ ...m, [eKey]: j as EventMatches }));
        onRoster?.(j.teamInfo ?? {});
      })
      .catch((e) => setEvents((m) => ({ ...m, [eKey]: { error: (e as Error).message } })));
  }, [target, eKey, showEvent, onRoster]);

  const profile = profiles[pKey] ?? profileCache.get(pKey);
  const ev = eKey ? (events[eKey] ?? eventCache.get(eKey)) : undefined;
  const roster = mergeRefs(target.names, ev && !("error" in ev) ? ev.teamInfo : undefined);

  return (
    <div className="min-w-0 space-y-3">
      {eKey && (
        <div className="seg-row">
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
              data-on={tab === k}
              className="seg-tab"
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {showEvent ? (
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
              names: roster,
              predict: ev.predict,
            }}
          >
            {ev.matches.length ? (
              <>
                <EventStats matches={ev.matches} teamId={ev.teamId} skills={ev.skills} t={t} />
                <MatchList matches={sortMatches(ev.matches)} teamId={ev.teamId} t={t} queue={ev.queue} />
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
        <ProfileResult
          data={profile.data}
          program={target.program}
          eventHref={(id) => teamScreenHref({ ...target, eventId: id }, backFromHere())}
          onEvent={(id) => {
            if (id === target.eventId) {
              setTab("event");
              window.scrollTo(0, 0);
              return true;
            }
            onLeave?.();
            return false;
          }}
        />
      )}
    </div>
  );
}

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
  const bodyRef = useRef<HTMLDivElement>(null);
  const [roster, setRoster] = useState<Record<string, TeamRef>>({});
  useSwipe({ onRight: () => (stack.length > 1 ? onBack() : onClose()) }, { target: bodyRef, enabled: !!target });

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
            {target && <TeamChip team={selfRef(target, roster)} className="text-base" highlight />}
          </div>
          {target && (
            <TeamStatsBody key={`${stack.length}:${target.number}`} target={target} onRoster={setRoster} onLeave={onClose} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function sortMatches(ms: Match[]): Match[] {
  return [...ms].sort(playOrder);
}
