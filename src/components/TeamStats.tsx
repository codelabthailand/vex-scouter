"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { ProfileResult, type ProfileData } from "@/components/TeamProfileView";

/*
 * Central "open a team's stats" — any team number anywhere (ours, partners,
 * opponents) calls openTeam() and gets the same season profile dialog
 * (events, awards, skills, ranks) fed by /api/team-profile.
 * Mounted once in the root layout. TeamChip uses it when given a `program`.
 */

export type TeamStatsTarget = {
  number: string;
  program: string; // VIQRC | V5RC | …
  seasonId?: number | null;
};

const Ctx = createContext<((t: TeamStatsTarget) => void) | null>(null);

/** Returns openTeam(), or null outside the provider (chips then stay plain). */
export function useOpenTeamStats() {
  return useContext(Ctx);
}

export function TeamStatsProvider({ children }: { children: React.ReactNode }) {
  const [target, setTarget] = useState<TeamStatsTarget | null>(null);
  const open = useCallback((t: TeamStatsTarget) => setTarget(t), []);
  return (
    <Ctx.Provider value={open}>
      {children}
      <TeamStatsDialog target={target} onClose={() => setTarget(null)} />
    </Ctx.Provider>
  );
}

type Result = { data: ProfileData } | { error: string };
const cache = new Map<string, Result>();

function TeamStatsDialog({ target, onClose }: { target: TeamStatsTarget | null; onClose: () => void }) {
  const key = target ? `${target.program}:${target.number}:${target.seasonId ?? ""}` : null;
  // Results live in state (React Compiler memoises reads of a plain Map);
  // the module cache only spares a refetch when the dialog is reopened.
  const [results, setResults] = useState<Record<string, Result>>({});

  useEffect(() => {
    if (!target || !key || cache.has(key)) return;
    const qs = new URLSearchParams({ team: target.number, program: target.program });
    if (target.seasonId) qs.set("season", String(target.seasonId));
    fetch(`/api/team-profile?${qs.toString()}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to load team");
        const r2: Result = { data: j as ProfileData };
        cache.set(key, r2);
        setResults((m) => ({ ...m, [key]: r2 }));
      })
      .catch((e) => {
        // Errors aren't kept: reopening retries.
        setResults((m) => ({ ...m, [key]: { error: (e as Error).message } }));
      });
  }, [target, key]);

  const result = key ? (results[key] ?? cache.get(key)) : undefined;
  const data = result && "data" in result ? result.data : null;
  const error = result && "error" in result ? result.error : null;

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle className="sr-only">{target?.number ?? "Team"}</DialogTitle>
        {error ? (
          <ErrorAlert message={error} size="md" />
        ) : data ? (
          <ProfileResult data={data} />
        ) : (
          <LoadingState size="md" label={target?.number} />
        )}
      </DialogContent>
    </Dialog>
  );
}
