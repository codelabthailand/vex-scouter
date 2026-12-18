"use client";

import { useEffect, useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { TeamStatsBody, clearTeamStatsCache, selfRef, type TeamStatsTarget } from "@/components/TeamStats";
import { PullToRefresh } from "@/components/PullToRefresh";
import type { SchoolEventDetail } from "@/lib/school";
import { readLocal } from "@/lib/school-match";

/**
 * Team screen inside an event (phone-app style): header = the team chip
 * (flag · number · name · rank · W/L/T) with back to the event; body =
 * "This event" matches + "Season" stats. Any team, ours or not.
 */
export function SchoolTeamView({
  eventId,
  number,
  program,
  seasonId,
}: {
  eventId: number;
  number: string;
  program: string;
  seasonId: number | null;
}) {
  // The event screen's last snapshot gives ranks/records + the event name
  // instantly; the body adds the full roster once its matches load.
  // Read after mount (localStorage isn't there during SSR → no hydration mismatch).
  const [cached, setCached] = useState<SchoolEventDetail | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setCached(readLocal<SchoolEventDetail>(`vex-scout:school-event:${eventId}`)),
    );
    return () => cancelAnimationFrame(id);
  }, [eventId]);
  const [roster, setRoster] = useState<Record<string, TeamRef>>({});
  const target: TeamStatsTarget = {
    number,
    program,
    seasonId,
    eventId,
    eventName: cached?.event.name,
    names: cached?.teamNames,
  };

  // Pull to refresh: drop this team's cache and remount the body (refetch).
  const [rev, setRev] = useState(0);
  const refresh = async () => {
    clearTeamStatsCache(target);
    setRev((n) => n + 1);
    await new Promise((r) => setTimeout(r, 800));
  };

  return (
    <PullToRefresh onRefresh={refresh}>
      <div data-program={program}>
      <AppHeader
        back
        title={<TeamChip team={selfRef(target, roster)} variant="plain" />}
        subtitle={cached?.event.name}
      />
      <TeamStatsBody key={`${number}:${rev}`} target={target} onRoster={setRoster} />
      </div>
    </PullToRefresh>
  );
}
