"use client";

import { createContext, useContext, useState } from "react";
import Link from "next/link";
import { ChevronRight, CircleHelp, Clock, Handshake, Hourglass, MapPin, Swords } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { predictMatch, type PredictModels, type Prediction } from "@/lib/predict";
import { useNow } from "@/hooks/useNow";
import { TeamChip, type TeamRef } from "@/components/TeamChip";
import { cn } from "@/lib/utils";
import { otherAlliance, toAlliance } from "@/lib/alliance";
import type { MonitorText } from "@/lib/i18n/monitor";
import type { Match } from "@/lib/robotevents/schemas";
import { SKILLS_QUOTA, fmtRelDay, fmtTime, fmtUntil, isCoop, matchLabel, matchStarted, sideOf } from "@/lib/school-match";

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
  /** OPR models per division (lib/predict) → win chance on upcoming matches. */
  predict?: PredictModels | null;
};

export const MatchScope = createContext<MatchScopeValue>({ names: {} });

export const refOf = (names: TeamNames, id: number): TeamRef =>
  names[String(id)] ?? { number: `#${id}` };

/** A team chip that opens stats within the current match scope. */
function ScopedChip({
  id,
  alliance,
  variant,
}: {
  id: number;
  alliance?: "red" | "blue" | "none";
  variant?: "chip" | "compact";
}) {
  const s = useContext(MatchScope);
  return (
    <TeamChip
      team={refOf(s.names, id)}
      alliance={alliance}
      variant={variant}
      program={s.program}
      seasonId={s.seasonId}
      eventId={s.eventId}
      eventName={s.eventName}
      eventNames={s.names}
    />
  );
}

/* ───────────── Prediction (owner: summary on the card, tap → details) ───────────── */

const pct = (p: number) => `${Math.round(p * 100)}%`;

/** Red|blue bar sized by the win chance. */
function WinBar({ pRed, className }: { pRed: number; className?: string }) {
  const w = Math.round(Math.min(0.97, Math.max(0.03, pRed)) * 100);
  return (
    <span className={cn("flex h-1.5 w-full overflow-hidden rounded-full", className)}>
      <span className="bg-alliance-red" style={{ width: `${w}%` }} />
      <span className="flex-1 bg-alliance-blue" />
    </span>
  );
}

/** Headline of a prediction: "Red favored · 62%" / "Expected ~180 pts" / not enough data. */
function predText(p: Prediction, t: MonitorText): string {
  if (!p.enough) return t.predLow;
  if (p.coop) return p.expected != null ? t.predExpected(p.expected, p.sigma) : t.predLow;
  if (p.pRed == null) return t.predLow;
  return p.pRed >= 0.5 ? t.predFavored(t.predRed, pct(p.pRed)) : t.predFavored(t.predBlue, pct(1 - p.pRed));
}

/** One line under an upcoming match: bar + headline; tap → MatchSheet. */
export function PredictLine({ match, t }: { match: Match; t: MonitorText }) {
  const s = useContext(MatchScope);
  const [open, setOpen] = useState(false);
  const p = predictMatch(s.predict, match);
  if (!p) return null;
  const side = !p.coop && p.enough && p.pRed != null ? (p.pRed >= 0.5 ? "text-alliance-red" : "text-alliance-blue") : "text-muted-foreground";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 flex w-full items-center gap-2 text-left text-sm"
      >
        <span className="text-muted-foreground">{p.coop ? "" : t.predWinChance}</span>
        {!p.coop && p.enough && p.pRed != null && <WinBar pRed={p.pRed} className="max-w-24 flex-1" />}
        {/* Card line: short form ("Red 62%") — the label + bar already say "win chance". */}
        <span className={cn("min-w-0 flex-1 truncate font-semibold", side)}>
          {!p.coop && p.enough && p.pRed != null
            ? p.pRed >= 0.5
              ? `${t.predRed} ${pct(p.pRed)}`
              : `${t.predBlue} ${pct(1 - p.pRed)}`
            : predText(p, t)}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
      <MatchSheet match={match} p={p} open={open} onOpenChange={setOpen} t={t} />
    </>
  );
}

/** Match details: time · field, win chance, each team's rank / record / OPR. */
function MatchSheet({
  match,
  p,
  open,
  onOpenChange,
  t,
}: {
  match: Match;
  p: Prediction;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  t: MonitorText;
}) {
  const s = useContext(MatchScope);
  const model = s.predict?.[String(match.division?.id ?? 0)];
  const sides = p.coop
    ? [{ color: "none" as const, ids: match.alliances.flatMap((a) => (a.teams ?? []).map((x) => x.team.id)) }]
    : (["red", "blue"] as const).map((c) => ({
        color: c,
        ids: (match.alliances.find((a) => a.color?.toLowerCase() === c)?.teams ?? []).map((x) => x.team.id),
      }));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <div className="min-w-0 space-y-4">
          <div className="pr-8">
            <DialogTitle className="text-lg">
              <span className="font-mono">{matchLabel(match)}</span> · {t.predUpcoming}
            </DialogTitle>
            <div className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
              {match.scheduled && <span className="fact">{fmtTime(match.scheduled, t.locale)}</span>}
              {match.field && <span>{match.field}</span>}
            </div>
          </div>

          <div className="space-y-2">
            {!p.coop && p.enough && p.pRed != null ? (
              <>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">{t.predWinChance}</span>
                  <span className="font-semibold">{predText(p, t)}</span>
                </div>
                <WinBar pRed={p.pRed} className="h-2" />
                <div className="flex justify-between text-sm font-semibold">
                  <span className="text-alliance-red">
                    {t.predRed} {pct(p.pRed)}
                  </span>
                  <span className="text-alliance-blue">
                    {t.predBlue} {pct(1 - p.pRed)}
                  </span>
                </div>
              </>
            ) : (
              <div className="text-sm font-semibold">{predText(p, t)}</div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{t.predTeams}</span>
              <span>{p.coop ? t.podiumAvg : "OPR"}</span>
            </div>
            {sides.map((side, i) => (
              <ul key={side.color} className={cn("space-y-2", i > 0 && "border-t pt-2")}>
                {side.ids.map((id) => (
                  <li key={id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1">
                      <ScopedChip id={id} alliance={side.color} />
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="fact block">
                        {(p.coop ? model?.avg[String(id)] : model?.opr[String(id)])?.toFixed(1) ?? "—"}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {t.played} <span className="font-mono tabular-nums">{model?.played[id] ?? 0}</span>
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">{p.coop ? t.predNoteIQ : t.predNote}</p>
          <Link href={p.coop ? "/guide#avg" : "/guide#opr"} className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
            <CircleHelp className="h-3.5 w-3.5" />
            {t.guideLink}
          </Link>
        </div>
      </DialogContent>
    </Dialog>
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

export function Result({
  match,
  teamId,
  t,
  stack = false,
}: {
  match: Match;
  teamId: number;
  t: MonitorText;
  /** Phone: W/L above the score (V5 rows are two lines tall anyway). */
  stack?: boolean;
}) {
  const side = sideOf(match, teamId);
  if (!isScored(match)) return <span className="text-sm text-muted-foreground">{t.waitingScore}</span>;
  if (isCoop(match)) {
    return (
      <span className="fact">
        {side.ourScore ?? "—"} <span className="text-xs font-normal text-muted-foreground">{t.pts}</span>
      </span>
    );
  }
  const res = outcomeOf(match, teamId)!;
  return (
    <span className={cn("flex items-center gap-1.5", stack && "flex-col items-end gap-0.5 sm:flex-row sm:items-center sm:gap-1.5")}>
      <span
        className={cn(
          "rounded px-1.5 text-sm font-bold text-white",
          res === "win" ? "bg-result-win" : res === "loss" ? "bg-result-loss" : "bg-result-tie",
        )}
      >
        {t[res]}
      </span>
      {/* Our score in the result colour, theirs muted. */}
      <span className="fact">
        <span
          className={cn(
            "font-bold",
            res === "win" ? "text-result-win" : res === "loss" ? "text-result-loss" : "text-result-tie",
          )}
        >
          {side.ourScore ?? 0}
        </span>
        <span className="text-muted-foreground">–{side.theirScore ?? 0}</span>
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

/** When a played match actually ran (started, else scheduled) + "N min ago". */
export function PlayedAt({ match, t }: { match: Match; t: MonitorText }) {
  const now = useNow();
  const at = match.started ?? match.scheduled;
  if (!at) return null;
  const ago = fmtUntil(at, now, t);
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <Clock className="h-4 w-4" />
      <span className="fact">{fmtTime(at, t.locale)}</span>
      {ago && <span className="text-sm">{ago}</span>}
    </span>
  );
}

/**
 * THE "next match" fact row (monitor card + team dialog): match · time
 * (scheduled struck through + ~ETA when the field runs late) · field ·
 * queue ("UP NEXT" / "N ahead") · countdown. Queue comes from queueFor().
 */
export function NextFacts({
  match,
  queue,
  now,
  t,
}: {
  match: Match;
  queue: { ahead: number; eta: string | null; nowLabel?: string | null } | null;
  now: number;
  t: MonitorText;
}) {
  const eta = queue?.eta ?? null;
  const late =
    eta && match.scheduled ? Math.round((new Date(eta).getTime() - new Date(match.scheduled).getTime()) / 60_000) : 0;
  const at = eta ?? match.scheduled;
  // Another day → show the date, not a long "in 16:45 h" countdown.
  const otherDay = !!at && new Date(at).toDateString() !== new Date(now).toDateString();
  const until = otherDay ? fmtRelDay(at, now, t, t.locale) : fmtUntil(at, now, t);
  // Past its ETA but the field hasn't reported it started: data is behind.
  const overdue = !otherDay && !!at && now - new Date(at).getTime() > 3 * 60_000;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="fact">{matchLabel(match)}</span>
      <span className="inline-flex items-center gap-1" aria-label={t.next}>
        <Clock className="h-3.5 w-3.5 text-primary" />
        {late >= 3 && (
          <span className="text-xs text-muted-foreground line-through">{fmtTime(match.scheduled, t.locale)}</span>
        )}
        <span className="fact">
          {late >= 3 ? "~" : ""}
          {fmtTime(late >= 3 ? eta : match.scheduled, t.locale)}
        </span>
      </span>
      {match.field && (
        <span className="inline-flex items-center gap-1 font-semibold">
          <MapPin className="h-3.5 w-3.5 text-primary" /> {match.field}
        </span>
      )}
      {queue &&
        (queue.ahead === 0 ? (
          <span className="rounded bg-primary px-1.5 py-0.5 text-xs font-bold text-primary-foreground">{t.upNext}</span>
        ) : (
          <span className="inline-flex items-center gap-1 font-semibold">
            <Hourglass className="h-3.5 w-3.5 text-primary" /> {t.matchesAhead(queue.ahead)}
            {queue.nowLabel && (
              <span className="font-normal text-muted-foreground">({t.fieldOn(queue.nowLabel)})</span>
            )}
          </span>
        ))}
      {overdue ? (
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">{t.awaitingField}</span>
      ) : (
        until && <span className={otherDay ? "font-semibold text-muted-foreground" : "font-semibold text-primary"}>{until}</span>
      )}
    </div>
  );
}

/** One-line played match: label · time · partner vs opponents (numbers only) · result. */
export function PlayedRow({ m, teamId, t }: { m: Match; teamId: number; t: MonitorText }) {
  const side = sideOf(m, teamId);
  const coop = isCoop(m);
  const ours = toAlliance(side.ourColor);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      {/* Phone: time under the match number so both alliances keep one line each. */}
      <span className="flex shrink-0 flex-col sm:flex-row sm:items-center sm:gap-2">
        <span className="fact">{matchLabel(m)}</span>
        <span className="text-xs text-muted-foreground sm:text-sm">{fmtTime(m.started ?? m.scheduled, t.locale)}</span>
      </span>
      {/* One line per side, same icons as the next-match card (no floating "vs" word). */}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        {/* Icon column + chips column (like Line): a wrapped chip lines up under
            the first chip, never under the icon (owner). */}
        {side.partners.length > 0 && (
          <span className="grid min-w-0 grid-cols-[1rem_minmax(0,1fr)] items-start gap-1">
            <Handshake className="mt-1 h-4 w-4 text-muted-foreground" aria-label={coop ? t.with : t.partner} />
            <span className="flex min-w-0 flex-wrap gap-1">
              {side.partners.map((id) => (
                <ScopedChip key={id} id={id} alliance={coop ? "none" : ours} variant="compact" />
              ))}
            </span>
          </span>
        )}
        {!coop && side.opponents.length > 0 && (
          <span className="grid min-w-0 grid-cols-[1rem_minmax(0,1fr)] items-start gap-1">
            <Swords className="mt-1 h-4 w-4 text-muted-foreground" aria-label={t.vs} />
            <span className="flex min-w-0 flex-wrap gap-1">
              {side.opponents.map((id) => (
                <ScopedChip key={id} id={id} alliance={otherAlliance(ours)} variant="compact" />
              ))}
            </span>
          </span>
        )}
      </span>
      <span className="ml-auto">
        <Result match={m} teamId={teamId} t={t} stack />
      </span>
    </div>
  );
}

/** Every match of one team, in play order: next = active, played = grey. */
export function MatchList({
  matches,
  teamId,
  t,
  title,
  queue,
}: {
  matches: Match[];
  teamId: number;
  t: MonitorText;
  title?: React.ReactNode;
  /** Queue/ETA of the next match (queueFor) — shown on that row. */
  queue?: { ahead: number; eta: string | null; nowLabel?: string | null } | null;
}) {
  const now = useNow();
  if (!matches.length) return null;
  const nextIdx = matches.findIndex((m) => !matchStarted(m));
  const split = nextIdx < 0 ? matches.length : nextIdx;
  const played = matches.slice(0, split);
  const next = nextIdx < 0 ? null : matches[nextIdx];
  const later = nextIdx < 0 ? [] : matches.slice(nextIdx + 1);

  // Three groups, each with a heading + its own state style (past / active /
  // future) so old, current and upcoming read apart on a dark theme.
  const groups: { key: string; label: string; state: string; rows: Match[] }[] = [
    { key: "played", label: t.groupPlayed(played.length), state: "state-past", rows: played },
    { key: "next", label: t.next, state: "state-active", rows: next ? [next] : [] },
    { key: "later", label: t.groupLater(later.length), state: "state-future", rows: later },
  ];

  return (
    <section className="space-y-3">
      {title && <h2 className="text-sm font-semibold">{title}</h2>}
      {groups
        .filter((g) => g.rows.length)
        .map((g) => (
          <div key={g.key}>
            <h3 className="mb-1.5 text-xs font-semibold text-muted-foreground">{g.label}</h3>
            <ul className="space-y-1.5">
              {g.rows.map((m) => (
                <li key={m.id} className={cn("rounded-md border px-3", g.key === "played" ? "py-1.5" : "py-2", g.state)}>
                  {g.key === "played" ? (
                    <PlayedRow m={m} teamId={teamId} t={t} />
                  ) : (
                    <>
                      {g.key === "next" ? (
                        <NextFacts match={m} queue={queue ?? null} now={now} t={t} />
                      ) : (
                        <div className="flex items-center gap-x-3 text-sm">
                          <span className="fact">{matchLabel(m)}</span>
                          <span className="text-muted-foreground">{fmtTime(m.scheduled, t.locale)}</span>
                          {m.field && <span className="truncate text-muted-foreground">{m.field}</span>}
                        </div>
                      )}
                      <Teams match={m} teamId={teamId} t={t} />
                      <PredictLine match={m} t={t} />
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}

/**
 * A team's numbers at ONE event, as one compact inline row (owner: no boxes,
 * least space, same font size). Rank lives in the TeamChip, not here.
 * V5: won · lost · tied · played. IQ (no win/loss): avg · best · played.
 * Both: skills total (tries).
 */
export function EventStats({
  matches,
  teamId,
  skills,
  t,
  className,
  compact = false,
}: {
  matches: Match[];
  teamId: number;
  skills?: {
    total: number;
    driver: number | null;
    programming: number | null;
    driverAttempts: number;
    programmingAttempts: number;
  } | null;
  t: MonitorText;
  className?: string;
  /** Card header: IQ (one more item, "Max") drops the D/P breakdown so it stays on one line. */
  compact?: boolean;
}) {
  // Qualification matches only — same basis as the official rank/average
  // (practice matches made Avg differ from the chip's number).
  const quals = matches.filter((m) => m.round === 2);
  const scored = quals.filter(isScored);
  const coop = matches.length ? matches.some(isCoop) : false;
  const pts = scored.map((m) => sideOf(m, teamId).ourScore ?? 0);
  // V5 W/L/T and the IQ average live in the TeamChip next to the rank (shared) —
  // never repeated here. Word first, then the value; columns split by a thin bar.
  const items: { key: string; label: string; value: React.ReactNode; tone?: string }[] = coop
    ? [{ key: "best", label: t.best, value: pts.length ? Math.max(...pts) : "—" }]
    : [];
  items.push({ key: "played", label: t.played, value: `${scored.length}/${quals.length}` });
  items.push({
    key: "skills",
    label: t.skills,
    value: skills ? (
      compact && coop ? (
        skills.total
      ) : (
      <>
        {skills.total}{" "}
        <span className="text-xs font-normal">
          (
          <SkillsQuota
            d={skills.driverAttempts}
            p={skills.programmingAttempts}
            driver={skills.driver}
            programming={skills.programming}
          />
          )
        </span>
      </>
      )
    ) : (
      "—"
    ),
  });
  return (
    <div className={cn("flex flex-wrap items-center gap-y-0.5", className)}>
      {items.map((c, i) => (
        <span key={c.key} className="whitespace-nowrap">
          {i > 0 && <span className="px-2 text-muted-foreground/60">/</span>}
          <span className={cn("text-xs text-muted-foreground", c.tone)}>{c.label}</span>{" "}
          <b className={cn("fact", c.tone)}>{c.value}</b>
        </span>
      ))}
    </div>
  );
}

/** Skills best/attempts per type: "D 138/1 · P 80/1" (score / tries used). */
export function SkillsQuota({
  d,
  p,
  driver,
  programming,
}: {
  d: number;
  p: number;
  driver?: number | null;
  programming?: number | null;
}) {
  const part = (label: string, score: number | null | undefined, n: number) => (
    <span className={cn(n >= SKILLS_QUOTA && "text-muted-foreground")}>
      {label} {score ?? "—"}/{n}
    </span>
  );
  return (
    <span className="whitespace-nowrap">
      {part("D", driver, d)} · {part("P", programming, p)}
    </span>
  );
}
