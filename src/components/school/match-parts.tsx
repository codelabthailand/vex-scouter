"use client";

import { createContext, useContext } from "react";
import { Handshake, ListChecks, Swords, Trophy, TrendingUp, Zap } from "lucide-react";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { cn } from "@/lib/utils";
import { otherAlliance, toAlliance } from "@/lib/alliance";
import type { MonitorText } from "@/lib/i18n/monitor";
import type { Match } from "@/lib/robotevents/schemas";
import { fmtTime, isCoop, matchLabel, matchStarted, sideOf } from "@/lib/school-match";

/*
 * Match building blocks shared by the coach monitor and the team-stats
 * dialog: who played with/against whom (alliance-coloured TeamChips that
 * open team stats), the result, and a full match list.
 */

export type TeamNames = Record<string, TeamRef>;

/** Where these matches happen — lets every chip open stats in the same event. */
export type MatchScopeValue = {
  program?: string;
  seasonId?: number;
  eventId?: number;
  eventName?: string;
  names: TeamNames;
};

export const MatchScope = createContext<MatchScopeValue>({ names: {} });

export const refOf = (names: TeamNames, id: number): TeamRef =>
  names[String(id)] ?? { number: `#${id}` };

/** A team chip that opens stats within the current match scope. */
function ScopedChip({ id, alliance }: { id: number; alliance?: "red" | "blue" | "none" }) {
  const s = useContext(MatchScope);
  return (
    <TeamChip
      team={refOf(s.names, id)}
      alliance={alliance}
      program={s.program}
      seasonId={s.seasonId}
      eventId={s.eventId}
      eventName={s.eventName}
      eventNames={s.names}
    />
  );
}

export function isScored(m: Match): boolean {
  return !!m.scored || m.alliances.some((a) => (a.score ?? 0) > 0);
}

export type Outcome = "win" | "loss" | "tie" | null;

/** V5 win/loss/tie from our side; null for IQ or unscored. */
export function outcomeOf(m: Match, teamId: number): Outcome {
  if (isCoop(m) || !isScored(m)) return null;
  const s = sideOf(m, teamId);
  const us = s.ourScore ?? 0;
  const them = s.theirScore ?? 0;
  return us > them ? "win" : us < them ? "loss" : "tie";
}

export function Result({ match, teamId, t }: { match: Match; teamId: number; t: MonitorText }) {
  const side = sideOf(match, teamId);
  if (!isScored(match)) return <span className="text-sm text-muted-foreground">{t.waitingScore}</span>;
  if (isCoop(match)) {
    return (
      <span className="font-mono text-lg font-bold">
        {side.ourScore ?? "—"} <span className="text-xs font-normal text-muted-foreground">{t.pts}</span>
      </span>
    );
  }
  const res = outcomeOf(match, teamId)!;
  return (
    <span className="flex items-center gap-1.5">
      <span
        className={cn(
          "rounded px-1.5 text-sm font-bold text-white",
          res === "win" ? "bg-green-600" : res === "loss" ? "bg-alliance-red" : "bg-muted-foreground",
        )}
      >
        {t[res]}
      </span>
      <span className="font-mono text-lg font-bold">
        {side.ourScore ?? 0}–{side.theirScore ?? 0}
      </span>
    </span>
  );
}

/** Icon column + chips column: wrapped chips stay aligned under the first. */
export function Line({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-1.5 grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-1.5">
      <span className="pt-1.5 text-muted-foreground" aria-label={label}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="flex min-w-0 flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** IQ: partner. V5: our side (with) + the other side (vs), alliance-coloured. */
export function Teams({ match, teamId, t }: { match: Match; teamId: number; t: MonitorText }) {
  const side = sideOf(match, teamId);
  if (isCoop(match)) {
    return (
      <Line icon={Handshake} label={t.partner}>
        {side.partners.length ? (
          side.partners.map((id) => <ScopedChip key={id} id={id} />)
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </Line>
    );
  }
  const ours = toAlliance(side.ourColor);
  return (
    <>
      <Line icon={Handshake} label={t.with}>
        {side.partners.map((id) => (
          <ScopedChip key={id} id={id} alliance={ours} />
        ))}
      </Line>
      <Line icon={Swords} label={t.vs}>
        {side.opponents.map((id) => (
          <ScopedChip key={id} id={id} alliance={otherAlliance(ours)} />
        ))}
      </Line>
    </>
  );
}

/** Every match of one team, in play order: next = active, played = grey. */
export function MatchList({
  matches,
  teamId,
  t,
  title,
}: {
  matches: Match[];
  teamId: number;
  t: MonitorText;
  title?: React.ReactNode;
}) {
  if (!matches.length) return null;
  const nextId = matches.find((m) => !matchStarted(m))?.id;
  return (
    <section className="rounded-lg border border-border bg-card">
      {title && <header className="border-b border-border/60 px-3 py-2 text-sm font-semibold">{title}</header>}
      <ul className="divide-y divide-border/50">
        {matches.map((m) => (
          <li
            key={m.id}
            className={cn(
              "px-3 py-2",
              m.id === nextId && "state-active border-l-4",
              matchStarted(m) && m.id !== nextId && "bg-muted/20",
            )}
          >
            <div className="flex items-center gap-x-3 text-sm">
              <span className="font-mono font-bold">{matchLabel(m)}</span>
              <span className="text-muted-foreground">{fmtTime(m.scheduled, t.locale)}</span>
              {m.field && <span className="truncate text-muted-foreground">{m.field}</span>}
              <span className="ml-auto">{matchStarted(m) && <Result match={m} teamId={teamId} t={t} />}</span>
            </div>
            <Teams match={m} teamId={teamId} t={t} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * A team's numbers at ONE event, as one compact inline row (owner: no boxes,
 * least space, same font size). Rank lives in the TeamChip, not here.
 * V5: won · lost · tied · played. IQ (no win/loss): avg · best · played.
 * Both: skills total (tries).
 */
function StatItem({
  icon: Icon,
  label,
  children,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap" aria-label={label}>
      {Icon && <Icon className="h-4 w-4 text-muted-foreground" />}
      {children}
    </span>
  );
}

export function EventStats({
  matches,
  teamId,
  skills,
  t,
  className,
}: {
  matches: Match[];
  teamId: number;
  skills?: { total: number; attempts: number } | null;
  t: MonitorText;
  className?: string;
}) {
  const scored = matches.filter(isScored);
  const coop = matches.length ? matches.some(isCoop) : false;
  const pts = scored.map((m) => sideOf(m, teamId).ourScore ?? 0);
  const o = scored.map((m) => outcomeOf(m, teamId));
  const count = (x: Outcome) => o.filter((y) => y === x).length;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono font-semibold", className)}>
      {coop ? (
        <>
          <StatItem icon={TrendingUp} label={t.avg}>
            {pts.length ? (pts.reduce((a, b) => a + b, 0) / pts.length).toFixed(1) : "—"}
          </StatItem>
          <StatItem icon={Trophy} label={t.best}>{pts.length ? Math.max(...pts) : "—"}</StatItem>
        </>
      ) : (
        <StatItem label={`${t.wins} / ${t.losses} / ${t.ties}`}>
          <span className="text-green-500">{count("win")}{t.win}</span>
          <span className="text-alliance-red">{count("loss")}{t.loss}</span>
          {count("tie") > 0 && <span>{count("tie")}{t.tie}</span>}
        </StatItem>
      )}
      <StatItem icon={ListChecks} label={t.played}>
        {scored.length}/{matches.length}
      </StatItem>
      <StatItem icon={Zap} label={t.skills}>
        {skills ? (
          <>
            {skills.total}
            <span className="font-sans font-normal text-muted-foreground">×{skills.attempts}</span>
          </>
        ) : (
          "—"
        )}
      </StatItem>
    </div>
  );
}
