"use client";

// Season profile of one team (best scores, events with their results) — the
// "this season" tab of TeamStats. Data from /api/team-profile. Who the team is
// stays in the header above; events are the same rows as the Events tab.
import { FactGrid } from "@/components/ui/fact-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { Flag } from "@/components/Flag";
import { EventGroups, EventRow } from "@/components/school/SchoolEventsView";
import { useMonitorText } from "@/lib/i18n/monitor";
import type { ProgramCode } from "@/lib/robotevents/programs";
import type { Award, Team } from "@/lib/robotevents/schemas";
import type { SchoolEventInfo, SchoolEventItem } from "@/lib/school";
import { fmtRecord, timingOf } from "@/lib/school-match";
import { AwardLines } from "@/components/school/AwardLines";
import { ResultsLink } from "@/components/school/ResultsLink";
import { awardTier } from "./EventAwards";

type EventSummary = {
  event: SchoolEventInfo;
  rank: number | null;
  wins: number | null;
  losses: number | null;
  ties: number | null;
  progScore: number | null;
  driverScore: number | null;
  skillsScore: number | null;
  awards: Award[];
};

export type ProfileData = {
  team: Team;
  season: { id: number; name: string };
  /** null = could not be loaded (never shown as 0). */
  totalAwards: number | null;
  totalEvents: number;
  bestSkillsScore: number | null;
  bestProg: number | null;
  bestDriver: number | null;
  bestEventRank: number | null;
  events: EventSummary[];
  /** Some part did not load: show it, don't keep it. */
  partial?: boolean;
};

export function ProfileResult({
  data,
  program,
  eventHref,
  onEvent,
}: {
  data: ProfileData;
  program: string;
  eventHref: (eventId: number) => string;
  /** Called on tap; true = handled here, don't navigate. */
  onEvent?: (eventId: number) => boolean;
}) {
  const { t } = useMonitorText();
  const { team, events } = data;
  const place = [team.location?.city, team.location?.country].filter(Boolean).join(", ");
  const byId = new Map(events.map((e) => [e.event.id, e]));
  // Next: soonest first; played: latest first (the API sends latest first).
  const items: SchoolEventItem[] = events.map((e) => ({
    event: e.event,
    program: program as ProgramCode,
    timing: timingOf(e.event),
    teams: [],
  }));
  const ordered = [...items.filter((e) => e.timing !== "past").reverse(), ...items.filter((e) => e.timing === "past")];

  const facts: [string, number | string | null][] = [
    [t.seasonEvents, data.totalEvents],
    [t.awards, data.totalAwards],
    [t.bestRank, data.bestEventRank && `#${data.bestEventRank}`],
    [t.bestSkills, data.bestSkillsScore],
    ["Driver", data.bestDriver],
    ["Programming", data.bestProg],
  ];

  return (
    <div className="space-y-4">
      {(team.grade || place) && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          {t.grade(team.grade ?? null)}
          <Flag country={team.location?.country ?? null} />
          <span className="truncate">{place}</span>
        </p>
      )}

      <FactGrid facts={facts} />

      {!!data.totalAwards && <ResultsLink team={team.number} />}

      {ordered.length ? (
        <EventGroups
          events={ordered}
          t={t}
          row={(e) => (
            <EventRow
              key={e.event.id}
              item={e}
              href={eventHref(e.event.id)}
              onOpen={onEvent && (() => onEvent(e.event.id))}
              hideTeams
              t={t}
            >
              <Results r={byId.get(e.event.id)!} isIQ={program === "VIQRC"} />
            </EventRow>
          )}
        />
      ) : (
        <EmptyState title={t.noSeasonEvents} />
      )}
    </div>
  );
}

/** What the team got at one event: rank, skills, awards. Nothing yet = nothing shown. */
function Results({ r, isIQ }: { r: EventSummary; isIQ: boolean }) {
  const { t } = useMonitorText();
  // IQ has no win/loss.
  const record = !isIQ && r.wins != null ? fmtRecord({ w: r.wins, l: r.losses ?? 0, t: r.ties ?? 0 }) : null;
  const awards = [...r.awards].sort((a, b) => awardTier(a.title) - awardTier(b.title));
  if (r.rank == null && r.skillsScore == null && !awards.length) return null;
  return (
    <div className="space-y-2 pt-1">
      {(r.rank != null || r.skillsScore != null) && (
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {r.rank != null && (
            <span>
              {t.rankLabel} <b className="text-base text-foreground">#{r.rank}</b>
              {record && <span className="fact"> ({record})</span>}
            </span>
          )}
          {r.skillsScore != null && (
            <span>
              Skills <b className="text-base text-foreground">{r.skillsScore}</b>
              <span className="fact"> (D {r.driverScore ?? 0} · P {r.progScore ?? 0})</span>
            </span>
          )}
        </div>
      )}
      {awards.length > 0 && <AwardLines awards={awards} />}
    </div>
  );
}
