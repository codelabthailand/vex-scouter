"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { PullToRefresh } from "@/components/PullToRefresh";
import { TeamChip } from "@/components/TeamChip";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-alert";
import { FactGrid } from "@/components/ui/fact-grid";
import { FilterPills } from "@/components/ui/filter-pills";
import { LoadingState } from "@/components/ui/loading-state";
import { eventHref } from "@/lib/followed-events";
import { useMonitorText } from "@/lib/i18n/monitor";
import type { SchoolResultsResponse, SchoolTeam } from "@/lib/school";
import { readLocal, writeLocal } from "@/lib/school-match";
import { AwardLines } from "./AwardLines";
import { EventRow } from "./SchoolEventsView";

const KEY = "vex-scout:results";

/** What CodeLab teams won this season: totals, then every event with its awards, latest first. */
export function ResultsView({ team }: { team: string | null }) {
  const { t } = useMonitorText();
  const [data, setData] = useState<SchoolResultsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(team);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/school/results");
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Failed to load");
      setData(j);
      setError(null);
      if (!j.partial) writeLocal(KEY, j);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setData((cur) => cur ?? readLocal<SchoolResultsResponse>(KEY));
      void load();
    });
    return () => cancelAnimationFrame(id);
  }, [load]);

  // Teams that won something, most awards first.
  const winners = useMemo(() => {
    const by = new Map<string, number>();
    for (const e of data?.events ?? [])
      for (const a of e.awards)
        for (const id of a.teamIds) {
          const n = e.teams.find((x) => x.id === id)!.number;
          by.set(n, (by.get(n) ?? 0) + 1);
        }
    if (team && !by.has(team)) by.set(team, 0);
    // The team it was opened for comes first, or its pill sits off screen.
    return [...by].sort((a, b) => Number(b[0] === team) - Number(a[0] === team) || b[1] - a[1] || a[0].localeCompare(b[0], undefined, { numeric: true }));
  }, [data, team]);

  const teamOf = (teams: SchoolTeam[], id: number) => teams.find((x) => x.id === id)!;
  const played = (data?.events ?? []).filter((e) => !pick || e.teams.some((x) => x.number === pick));
  const won = played
    .map((e) => ({ ...e, awards: e.awards.filter((a) => !pick || a.teamIds.some((id) => teamOf(e.teams, id).number === pick)) }))
    .filter((e) => e.awards.length);
  const total = won.reduce((n, e) => n + e.awards.length, 0);
  const backHere = `/results${pick ? `?team=${encodeURIComponent(pick)}` : ""}`;

  return (
    <PullToRefresh onRefresh={load}>
      <div className="space-y-4">
        <AppHeader back="/" title={t.navResults} />
        {error && !data && <ErrorAlert message={error} size="md" />}
        {!data && !error && <LoadingState size="md" label={t.loading} />}
        {data && (
          <>
            {winners.length > 0 && (
              <FilterPills
                value={pick}
                onChange={setPick}
                options={[{ value: null as string | null, label: t.resultsAll }, ...winners.map(([n, count]) => ({ value: n as string | null, label: n, count, mono: true }))]}
              />
            )}
            <FactGrid
              facts={[
                [t.awards, total],
                [t.resultsWon, won.length],
                pick ? [t.resultsPlayed, played.length] : [t.resultsTeams, winners.filter(([, n]) => n > 0).length],
              ]}
            />
            {data.partial && <p className="text-sm text-muted-foreground">{t.resultsPartial}</p>}
            {won.length ? (
              <ul className="space-y-3">
                {won.map((e) => (
                  <EventRow key={e.event.id} item={e} href={`${eventHref(e)}&tab=awards&back=${encodeURIComponent(backHere)}`} hideTeams plain t={t}>
                    <div className="pt-2">
                      <AwardLines
                        awards={e.awards}
                        who={(a) =>
                          a.teamIds.map((id) => {
                            const x = teamOf(e.teams, id);
                            return <TeamChip key={id} team={{ number: x.number, name: x.teamName, country: x.country }} variant="plain" />;
                          })
                        }
                      />
                    </div>
                  </EventRow>
                ))}
              </ul>
            ) : (
              <EmptyState title={t.resultsNone} />
            )}
          </>
        )}
      </div>
    </PullToRefresh>
  );
}
