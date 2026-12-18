"use client";

// Season profile of one team (awards, events, best scores) — the
// "this season" tab of TeamStats. Data from /api/team-profile.
import {
  Calendar,
  MapPin,
  Building2,
  Trophy,
  Medal,
  Award as AwardIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Stat } from "@/components/ui/stat";
import { countryFlag } from "@/lib/country-flags";
import type { Award, Team } from "@/lib/robotevents/schemas";
import { EventAwardsCard, groupAwardsByEvent } from "./EventAwards";


type EventSummary = {
  event: {
    id: number;
    name: string;
    start?: string | null;
    level?: string | null;
  };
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
  totalAwards: number;
  totalEvents: number;
  bestSkillsScore: number | null;
  bestProg: number | null;
  bestDriver: number | null;
  bestEventRank: number | null;
  events: EventSummary[];
};

export function ProfileResult({ data }: { data: ProfileData }) {
  const { team, events } = data;
  const loc = [
    team.location?.city,
    team.location?.region,
    team.location?.country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-5">
      {/* Team header */}
      <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono text-2xl font-bold text-primary">
            {team.number}
          </span>
          <span className="text-lg font-semibold text-foreground">
            {team.team_name ?? "—"}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {team.organization && (
            <span className="flex items-center gap-1">
              <Building2 className="h-3 w-3" /> {team.organization}
            </span>
          )}
          {loc && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" />
              {countryFlag(team.location?.country)} {loc}
            </span>
          )}
          {team.grade && (
            <Badge variant="muted" className="text-[10px]">
              {team.grade}
            </Badge>
          )}
        </div>
        <div className="mt-2 text-[11px] font-mono text-muted-foreground">
          Season: {data.season.name}
        </div>
      </div>

      {/* Season stats */}
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-6">
        <Stat pill label="Events" value={data.totalEvents} />
        <Stat pill label="Awards" value={data.totalAwards} />
        <Stat pill label="Best Skills" value={data.bestSkillsScore ?? "—"} />
        <Stat pill label="Best Prog" value={data.bestProg ?? "—"} />
        <Stat pill label="Best Driver" value={data.bestDriver ?? "—"} />
        <Stat pill label="Best Rank" value={data.bestEventRank ?? "—"} />
      </div>

      {/* All awards across the season, grouped by event. Hidden when no
          awards so teams without trophies don't see an empty section. */}
      {data.totalAwards > 0 && (
        <section>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Awards ({data.totalAwards})
          </h3>
          <ul className="flex flex-col gap-2">
            {groupAwardsByEvent(events).map(({ event, awards }) => (
              <EventAwardsCard key={event.id} event={event} awards={awards} />
            ))}
          </ul>
        </section>
      )}

      {/* Per-event breakdown */}
      <section>
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Events ({events.length})
        </h3>
        {events.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No events this season.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {events.map((es) => (
              <EventCard key={es.event.id} summary={es} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}


function EventCard({ summary }: { summary: EventSummary }) {
  const {
    event,
    rank,
    wins,
    losses,
    ties,
    progScore,
    driverScore,
    skillsScore,
    awards,
  } = summary;
  const start = event.start ? new Date(event.start) : null;

  return (
    <li className="rounded-lg border border-border bg-card p-3 sm:p-4 space-y-2">
      <div>
        <div className="text-sm font-medium text-foreground">{event.name}</div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground mt-1">
          {start && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {start.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          )}
          {event.level && <span>· {event.level}</span>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {rank != null && (
          <Stat pill
            label="Rank"
            value={
              <span>
                #{rank}
                {(wins != null || losses != null) && (
                  <span className="text-[10px] text-muted-foreground ml-1">
                    ({wins ?? 0}-{losses ?? 0}-{ties ?? 0})
                  </span>
                )}
              </span>
            }
          />
        )}
        {skillsScore != null && (
          <Stat pill label="Skills" value={skillsScore} />
        )}
        {progScore != null && <Stat pill label="Prog" value={progScore} />}
        {driverScore != null && <Stat pill label="Driver" value={driverScore} />}
      </div>

      {awards.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {awards.map((a) => {
            const v = awardVariant(a.title);
            return (
              <Badge key={a.id} variant={v.variant}>
                {v.icon}
                <span className="truncate">{a.title}</span>
              </Badge>
            );
          })}
        </div>
      )}
    </li>
  );
}


function awardVariant(title: string): {
  variant: "gold" | "silver" | "bronze" | "outline";
  icon: React.ReactNode;
} {
  if (/excellence/i.test(title))
    return { variant: "gold", icon: <Trophy className="h-3 w-3" /> };
  if (/tournament champion/i.test(title))
    return { variant: "silver", icon: <Medal className="h-3 w-3" /> };
  if (/tournament finalist/i.test(title))
    return { variant: "bronze", icon: <Medal className="h-3 w-3" /> };
  return { variant: "outline", icon: <AwardIcon className="h-3 w-3" /> };
}
