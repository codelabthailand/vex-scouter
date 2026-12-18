"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, CircleCheck, CircleHelp, CircleX, Clock, LocateFixed, MapPin, Trophy } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TeamChip } from "@/components/TeamChip";
import { cn } from "@/lib/utils";
import { toAlliance } from "@/lib/alliance";
import { useNow } from "@/hooks/useNow";
import type { MonitorText } from "@/lib/i18n/monitor";
import type { Match } from "@/lib/robotevents/schemas";
import type { SchoolEventDetail, TeamAtEvent } from "@/lib/school";
import { FilterPills } from "@/components/ui/filter-pills";
import { Switch } from "@/components/ui/switch";
import { excellenceRows, type Gate } from "@/lib/excellence";
import { Input } from "@/components/ui/input";
import { ROUNDS, SKILLS_QUOTA, fmtRecord, fmtRelDay, isElim, rankColClass, roundStage, fmtTime, fmtUntil, isCoop, matchLabel, matchStarted, playOrder, sideOf } from "@/lib/school-match";
import { SkillsQuota, isScored, refOf } from "./match-parts";

/*
 * Extra tabs of the event screen (owner: like the VEX Via app, inside the
 * event — no more bottom-nav items):
 *   TimeView   upcoming matches of OUR teams in time order (so none is missed)
 *   RankTable  qualification rankings, all teams, ours highlighted
 *   SkillsTable skills standings, all teams, ours highlighted
 *   MatchesView every match of the event, ours highlighted
 *   AllTeamsView every registered team, searchable, ours highlighted
 *   AwardsView  awards in the event's order + winners
 */

type ChipCtx = { data: SchoolEventDetail };

function ScopedChip({
  id,
  ctx,
  alliance = "none",
  highlight = false,
  bare = false,
  variant,
}: {
  id: number;
  ctx: ChipCtx;
  alliance?: "red" | "blue" | "none";
  highlight?: boolean;
  /** Hide rank / W-L-T inside the chip (a table already has those columns). */
  bare?: boolean;
  variant?: "chip" | "compact";
}) {
  const { data } = ctx;
  const ref = refOf(data.teamNames, id);
  return (
    <TeamChip
      team={bare ? { ...ref, rank: null, record: null, avg: null } : ref}
      alliance={alliance}
      highlight={highlight}
      variant={variant}
      program={data.program}
      seasonId={data.seasonId}
      eventId={data.event.id}
      eventName={data.event.name}
      eventNames={data.teamNames}
    />
  );
}

/* ───────────── Time view ───────────── */

/**
 * "Don't miss a match": only matches NOT played yet, in time order —
 * ETA (scheduled + the division's current delay) · match · field · our team
 * (alliance colour) · countdown. The first row is the very next one.
 */
export function TimeView({ teams, data, t }: { teams: TeamAtEvent[]; data: SchoolEventDetail; t: MonitorText }) {
  const now = useNow();
  const rows = useMemo(() => {
    const byId = new Map<number, { m: Match; ourIds: number[] }>();
    for (const x of teams)
      for (const m of x.matches) {
        if (matchStarted(m)) continue;
        const r = byId.get(m.id) ?? { m, ourIds: [] };
        if (!r.ourIds.includes(x.team.id)) r.ourIds.push(x.team.id);
        byId.set(m.id, r);
      }
    return [...byId.values()].sort((a, b) => playOrder(a.m, b.m));
  }, [teams]);

  // Same rule as queueFor: today's delay only shifts today's matches.
  const delayOf = (m: Match) =>
    m.scheduled && new Date(m.scheduled).toDateString() === new Date().toDateString()
      ? Math.max(0, data.divisions.find((d) => d.id === m.division?.id)?.delayMin ?? 0)
      : 0;
  const ctx = { data };

  if (!rows.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noMoreMatches}</div>;

  return (
    <ul className="space-y-1.5">
      {rows.map(({ m, ourIds }, i) => {
        const delay = delayOf(m);
        const eta = m.scheduled ? new Date(new Date(m.scheduled).getTime() + delay * 60_000).toISOString() : null;
        // Not today → show the day instead of a long "in 16:37 h" countdown.
        const otherDay = !!eta && new Date(eta).toDateString() !== new Date(now).toDateString();
        const until = otherDay ? fmtRelDay(eta, now, t, t.locale) : fmtUntil(eta, now, t);
        const coop = isCoop(m);
        return (
          <li
            key={m.id}
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border px-3 py-2",
              i === 0 ? "state-active" : "state-future",
            )}
          >
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-primary" />
              <span className="fact">
                {delay >= 3 ? "~" : ""}
                {fmtTime(eta, t.locale)}
              </span>
            </span>
            <span className="fact">{matchLabel(m)}</span>
            {m.field && (
              <span className="inline-flex items-center gap-1 text-sm font-semibold">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                {m.field}
              </span>
            )}
            {until && (
              <span className={cn("ml-auto text-sm font-semibold", otherDay ? "text-muted-foreground" : "text-primary")}>
                {until}
              </span>
            )}
            <div className="flex w-full flex-wrap gap-1.5">
              {ourIds.map((id) => (
                <ScopedChip key={id} id={id} ctx={ctx} alliance={coop ? "none" : toAlliance(sideOf(m, id).ourColor)} />
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ───────────── Rankings ───────────── */

type Metric = "rank" | "opr" | "dpr" | "ccwm";

/** "Sort: OPR ▾" — each choice carries its plain-language meaning. */
function SortMenu({
  metrics,
  value,
  onChange,
  t,
}: {
  metrics: Metric[];
  value: Metric;
  onChange: (m: Metric) => void;
  t: MonitorText;
}) {
  const name = (m: Metric) => (m === "rank" ? t.sortRank : m.toUpperCase());
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="ml-auto flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-3 py-1.5 text-sm font-semibold outline-none">
        <span className="text-muted-foreground">{t.sortBy}</span>
        <span className={value === "rank" ? "" : "text-primary"}>{name(value)}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-64">
        {metrics.map((m) => (
          <DropdownMenuItem key={m} active={value === m} onSelect={() => onChange(m)} className="flex-col items-start gap-0">
            <span className="font-semibold">{name(m)}</span>
            <span className="text-xs text-muted-foreground">{t.metricHint[m]}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DivisionPicker({
  data,
  value,
  onChange,
  className,
}: {
  data: SchoolEventDetail;
  value: number | null;
  onChange: (v: number) => void;
  className?: string;
}) {
  const divs = data.divisions.filter((d) => d.total > 0);
  if (divs.length < 2) return null;
  return (
    <FilterPills<number | null>
      options={divs.map((d) => ({ value: d.id, label: d.name }))}
      value={value}
      onChange={(v) => v != null && onChange(v)}
      className={className}
    />
  );
}

/* ───────────── Podium (Ranking / Skills, owner: hybrid like VEX Via) ───────────── */

const PLACE_TONE = ["text-tier-gold", "text-tier-silver", "text-tier-bronze"] as const;

/** Search by team number, team name or school (same fields as All teams). */
function useTeamSearch(data: SchoolEventDetail) {
  const [q, setQ] = useState("");
  const org = useMemo(() => new Map((data.roster ?? []).map((r) => [r.teamId, r])), [data.roster]);
  const needle = q.trim().toLowerCase();
  const hit = (id: number) => {
    if (!needle) return true;
    const ref = refOf(data.teamNames, id);
    const r = org.get(id);
    return [ref.number, ref.name, r?.organization, r?.city].some((v) => v?.toLowerCase().includes(needle));
  };
  return { q, setQ, searching: needle.length > 0, hit, orgOf: (id: number) => org.get(id)?.organization ?? null };
}

/** Top-3 card: big place, team + school, big number, a details line. */
function PodiumCard({
  place,
  id,
  ctx,
  ours,
  org,
  value,
  valueLabel,
  details,
}: {
  place: number;
  id: number;
  ctx: ChipCtx;
  ours: boolean;
  org: string | null;
  value: React.ReactNode;
  valueLabel: string;
  details?: React.ReactNode;
}) {
  return (
    <li
      data-our-row={ours ? "" : undefined}
      className={cn("rounded-lg border p-3", ours ? "state-active" : `podium-${Math.min(place, 3)}`)}
    >
      <div className="flex items-center gap-3">
        <span className={cn("podium-place", PLACE_TONE[Math.min(place, 3) - 1])}>{place}</span>
        <span className="min-w-0 flex-1">
          <ScopedChip id={id} ctx={ctx} bare />
          {org && <span className="mt-1 block truncate px-1 text-xs text-muted-foreground">{org}</span>}
        </span>
        <span className="shrink-0 text-right">
          <span className="podium-value">{value}</span>
          <span className="block text-xs text-muted-foreground">{valueLabel}</span>
        </span>
      </div>
      {details && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 pl-10 text-xs text-muted-foreground">{details}</div>}
    </li>
  );
}

/** "Label value" pair inside a podium details line. */
function Stat({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <span>
      {k} <span className="font-mono font-semibold tabular-nums text-foreground">{v}</span>
    </span>
  );
}

export function RankTable({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const coop = data.program === "VIQRC";
  // Open on the division that has most of our teams.
  const [div, setDiv] = useState<number | null>(() => {
    const count = new Map<number, number>();
    for (const r of data.rankings) if (ourIds.has(r.teamId) && r.divisionId != null)
      count.set(r.divisionId, (count.get(r.divisionId) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? data.rankings[0]?.divisionId ?? null;
  });
  // Sort by the official rank or a power rating (lib/opr); DPR: lower = better.
  const [metric, setMetric] = useState<Metric>("rank");
  const inDiv = data.rankings.filter((r) => div == null || r.divisionId === div);
  const rows =
    metric === "rank"
      ? inDiv
      : [...inDiv].sort((a, b) =>
          metric === "dpr" ? (a.dpr ?? 1e9) - (b.dpr ?? 1e9) : (b[metric] ?? -1e9) - (a[metric] ?? -1e9),
        );
  const hasPower = inDiv.some((r) => r.opr != null);
  const rankCol = rankColClass(Math.max(0, ...rows.map((r) => r.rank)));
  const ctx = { data };
  const search = useTeamSearch(data);
  // Not searching: the top 3 (of the current sort) become big cards, the rest stay compact rows.
  const podium = search.searching ? [] : rows.slice(0, 3);
  const listed = search.searching ? rows.filter((r) => search.hit(r.teamId)) : rows.slice(3);
  const record = (r: (typeof rows)[number]) => fmtRecord({ w: r.wins, l: r.losses, t: r.ties });
  if (!data.rankings.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noRankings}</div>;
  return (
    <div className="space-y-2">
      {/* One line: division pills (which list) + a small sort menu that says what each number means. */}
      <div className="flex items-center gap-2">
        <DivisionPicker data={data} value={div} onChange={setDiv} className="mx-0 min-w-0 flex-1 px-0" />
        {hasPower && (
          <SortMenu metrics={coop ? ["rank", "opr"] : ["rank", "opr", "dpr", "ccwm"]} value={metric} onChange={setMetric} t={t} />
        )}
      </div>
      <Input value={search.q} onChange={(e) => search.setQ(e.target.value)} placeholder={t.searchTeams} />
      {podium.length > 0 && (
        <ul className="space-y-2">
          {podium.map((r, i) => (
            <PodiumCard
              key={`${r.divisionId}:${r.teamId}`}
              place={metric === "rank" ? r.rank : i + 1}
              id={r.teamId}
              ctx={ctx}
              ours={ourIds.has(r.teamId)}
              org={search.orgOf(r.teamId)}
              value={
                metric !== "rank"
                  ? (r[metric]?.toFixed(1) ?? "—")
                  : coop
                    ? (r.avgPoints?.toFixed(1) ?? "—")
                    : record(r)
              }
              valueLabel={metric !== "rank" ? metric.toUpperCase() : coop ? t.podiumAvg : t.podiumRecord}
              details={
                <>
                  {metric !== "rank" && !coop && <Stat k={t.podiumRecord} v={record(r)} />}
                  {!coop && (
                    <>
                      <Stat k="WP" v={r.wp ?? "—"} />
                      <Stat k="AP" v={r.ap ?? "—"} />
                      <Stat k="SP" v={r.sp ?? "—"} />
                    </>
                  )}
                  <Stat k={t.played} v={`${r.played}/${r.total}`} />
                </>
              }
            />
          ))}
        </ul>
      )}
      {search.searching && !listed.length && (
        <div className="py-6 text-center text-sm text-muted-foreground">{t.noMatchFound}</div>
      )}
      <ul className="space-y-1">
        {listed.map((r) => (
          <li
            key={`${r.divisionId}:${r.teamId}`}
            data-our-row={ourIds.has(r.teamId) ? "" : undefined}
            className={cn(
              "flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border px-1.5 py-1.5 text-sm",
              ourIds.has(r.teamId) ? "state-active" : "border-transparent",
            )}
          >
            <span className={cn("fact shrink-0 text-right", rankCol)}>{r.rank}</span>
            <span className="min-w-0 flex-1">
              <ScopedChip id={r.teamId} ctx={ctx} bare />
            </span>
            {/* Same two-line cell as Skills: value on top, matches played below. */}
            <span className="shrink-0 text-right">
              <span className="fact block">
                {metric !== "rank"
                  ? (r[metric]?.toFixed(1) ?? "—")
                  : coop
                    ? r.avgPoints != null
                      ? r.avgPoints.toFixed(1)
                      : "—"
                    : fmtRecord({ w: r.wins, l: r.losses, t: r.ties })}
              </span>
              <span className="block text-[11px] text-muted-foreground">
                {metric !== "rank" && !coop ? (
                  <span className="font-mono tabular-nums">{fmtRecord({ w: r.wins, l: r.losses, t: r.ties })}</span>
                ) : (
                  <>
                    {t.played} <span className="font-mono tabular-nums">{r.played}/{r.total}</span>
                  </>
                )}
              </span>
            </span>
            {/* Our rows (V5): the tie-breakers behind the rank — WP, then AP, then SP. */}
            {!coop && ourIds.has(r.teamId) && (
              <span className="basis-full text-[11px] text-muted-foreground">
                <span className={cn("inline-block", rankCol)} />
                <span className="ml-2">
                  {(
                    [
                      ["WP", r.wp],
                      ["AP", r.ap],
                      ["SP", r.sp],
                    ] as const
                  ).map(([k, v], i) => (
                    <span key={k}>
                      {i > 0 && " · "}
                      {k} <span className="font-mono tabular-nums text-foreground">{v ?? "—"}</span>
                    </span>
                  ))}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {metric === "rank" ? (coop ? t.rankHintIQ : t.rankHintV5) : t.oprHint}
      </p>
      <Link href={`/guide#${metric === "rank" ? "rank" : metric}`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
        <CircleHelp className="h-3.5 w-3.5" />
        {t.guideLink}
      </Link>
      <FindOursButton label={t.findOurs} deps={`${div}:${metric}:${search.q}`} />
    </div>
  );
}

/* ───────────── Skills ───────────── */

export function SkillsTable({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const ctx = { data };
  // Our teams with no run yet still get a row at the bottom ("not yet"),
  // so the floating button can always find them.
  const listed = new Set(data.skillsTable.map((r) => r.teamId));
  const notYet = [...ourIds].filter((id) => !listed.has(id));
  const rows = [
    ...data.skillsTable,
    ...notYet.map((teamId) => ({
      teamId,
      rank: null as number | null,
      total: null as number | null,
      driver: null,
      programming: null,
      driverAttempts: 0,
      programmingAttempts: 0,
    })),
  ];
  const search = useTeamSearch(data);
  if (!rows.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noSkills}</div>;
  const rankCol = rankColClass(Math.max(0, ...rows.map((r) => r.rank ?? 0)));
  const ran = data.skillsTable.filter((r) => r.total != null);
  const avg = ran.length ? ran.reduce((n, r) => n + (r.total ?? 0), 0) / ran.length : null;
  const allTeams = Math.max(data.roster?.length ?? 0, ran.length);
  const podium = search.searching ? [] : rows.slice(0, 3).filter((r) => r.total != null);
  const shown = search.searching ? rows.filter((r) => search.hit(r.teamId)) : rows.slice(podium.length);
  const runs = (score: number | null, n: number) => `${score ?? "—"} (${n}/${SKILLS_QUOTA})`;
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{t.skillsSummary(ran.length, allTeams, avg)}</p>
      <Input value={search.q} onChange={(e) => search.setQ(e.target.value)} placeholder={t.searchTeams} />
      {podium.length > 0 && (
        <ul className="space-y-2">
          {podium.map((r, i) => (
            <PodiumCard
              key={r.teamId}
              place={r.rank ?? i + 1}
              id={r.teamId}
              ctx={ctx}
              ours={ourIds.has(r.teamId)}
              org={search.orgOf(r.teamId)}
              value={r.total}
              valueLabel={t.podiumTotal}
              details={
                <>
                  <Stat k={t.podiumAuto} v={runs(r.programming, r.programmingAttempts)} />
                  <Stat k={t.podiumDriver} v={runs(r.driver, r.driverAttempts)} />
                </>
              }
            />
          ))}
        </ul>
      )}
      {search.searching && !shown.length && (
        <div className="py-6 text-center text-sm text-muted-foreground">{t.noMatchFound}</div>
      )}
      <ul className="space-y-1">
        {shown.map((r) => (
          <li
            key={r.teamId}
            data-our-row={ourIds.has(r.teamId) ? "" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-md border px-1.5 py-1.5 text-sm",
              ourIds.has(r.teamId) ? "state-active" : "border-transparent",
            )}
          >
            <span className={cn("fact shrink-0 text-right", rankCol)}>{r.rank ?? "—"}</span>
            <span className="min-w-0 flex-1">
              <ScopedChip id={r.teamId} ctx={ctx} bare />
            </span>
            <span className="shrink-0 text-right">
              {r.total == null ? (
                <span className="block text-sm text-muted-foreground">{t.skillsNotYet}</span>
              ) : (
                <>
                  <span className="fact block">{r.total}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    <SkillsQuota
                      d={r.driverAttempts}
                      p={r.programmingAttempts}
                      driver={r.driver}
                      programming={r.programming}
                    />
                  </span>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t.skillsHint}</p>
      <FindOursButton label={t.findOurs} deps={search.q} />
    </div>
  );
}

/* ───────────── All matches ───────────── */

/** Division that holds most of our teams (tabs open there). */
function ourDivision(data: SchoolEventDetail): number | null {
  const count = new Map<number, number>();
  for (const x of data.teams) if (x.divisionId != null) count.set(x.divisionId, (count.get(x.divisionId) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? data.divisions[0]?.id ?? null;
}

/**
 * Every match of the event in play order (VEX Via style): one line per
 * alliance with its score at the end, winner's score bold in its colour.
 * Matches with one of ours are tinted; "Ours" narrows the list to them.
 */
export function MatchesView({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const [div, setDiv] = useState<number | null>(() => ourDivision(data));
  const [oursOnly, setOursOnly] = useState(false);
  const ctx = { data };
  const hasOurs = (m: Match) => m.alliances.some((a) => (a.teams ?? []).some((x) => ourIds.has(x.team.id)));
  const all = data.allMatches ?? []; // snapshots cached before this field existed
  const inDiv = all.filter((m) => div == null || (m.division?.id ?? null) === div || data.divisions.length < 2);
  const rows = oursOnly ? inDiv.filter(hasOurs) : inDiv;
  const nowLabel = data.divisions.find((d) => d.id === div)?.current?.label ?? data.divisions[0]?.current?.label ?? null;
  if (!all.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noMatches}</div>;
  return (
    <div className="space-y-2">
      {/* One line: division pills (which list) + an "ours only" switch (a filter) — different controls, different looks. */}
      <div className="flex items-center gap-3">
        <DivisionPicker data={data} value={div} onChange={setDiv} className="mx-0 min-w-0 flex-1 px-0" />
        <label className="ml-auto flex shrink-0 cursor-pointer items-center gap-2 text-sm font-semibold">
          <span className={oursOnly ? "text-primary" : "text-muted-foreground"}>
            {t.ourMatches} <span className="font-mono tabular-nums">{inDiv.filter(hasOurs).length}</span>
          </span>
          <Switch checked={oursOnly} onChange={setOursOnly} />
        </label>
      </div>
      <ul className="space-y-1.5">
        {rows.map((m) => {
          const ours = hasOurs(m);
          const coop = isCoop(m);
          const scored = isScored(m);
          const scores = m.alliances.map((a) => a.score ?? 0);
          const top = Math.max(...scores);
          const isNow = !!nowLabel && matchLabel(m) === nowLabel && !scored;
          return (
            <li
              key={m.id}
              data-our-row={ours ? "" : undefined}
              className={cn(
                "flex items-start gap-2 rounded-md border px-2 py-1.5 text-sm",
                ours ? "state-active" : scored ? "state-past" : "border-transparent",
              )}
            >
              <span className="flex w-14 shrink-0 flex-col">
                <span className="fact">{matchLabel(m)}</span>
                <span className={cn("text-xs", isNow ? "font-semibold text-primary" : "text-muted-foreground")}>
                  {fmtTime(m.started ?? m.scheduled, t.locale)}
                </span>
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                {/* IQ teamwork: both teams of the pair on one line. */}
                {(coop
                  ? [{ color: "none", score: top, teams: m.alliances.flatMap((a) => a.teams ?? []) }]
                  : m.alliances
                ).map((a, i) => {
                  const win = scored && !coop && scores[i] === top && scores.some((x) => x !== top);
                  return (
                    <span key={a.color} className="flex min-w-0 items-center gap-1">
                      <span className="flex min-w-0 flex-1 flex-wrap gap-1">
                        {(a.teams ?? []).map((x) => (
                          <ScopedChip
                            key={x.team.id}
                            id={x.team.id}
                            ctx={ctx}
                            variant="compact"
                            highlight={ourIds.has(x.team.id)}
                            alliance={coop ? "none" : toAlliance(a.color)}
                          />
                        ))}
                      </span>
                      {scored && !coop && (
                        <span
                          className={cn(
                            "fact w-9 shrink-0 text-right",
                            win
                              ? toAlliance(a.color) === "red"
                                ? "font-bold text-alliance-red"
                                : "font-bold text-alliance-blue"
                              : "text-muted-foreground",
                          )}
                        >
                          {a.score ?? 0}
                        </span>
                      )}
                    </span>
                  );
                })}
              </span>
              {/* IQ teamwork: one shared score for the pair. */}
              {scored && coop && <span className="fact w-9 shrink-0 text-right">{top}</span>}
            </li>
          );
        })}
      </ul>
      <FindOursButton label={t.findOurs} deps={`${div}:${oursOnly}`} />
    </div>
  );
}

/* ───────────── Bracket (V5 eliminations) ───────────── */

/**
 * Elimination bracket as stacked rounds (R16 → QF → SF → F) — a phone can't
 * fit bracket columns. One card per pairing: both alliances, every match's
 * score (finals can be best of 3), the winner's line bold. Ours tinted.
 */
export function BracketView({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const [div, setDiv] = useState<number | null>(() => ourDivision(data));
  const ctx = { data };
  const elim = (data.allMatches ?? []).filter(
    (m) => isElim(m) && (div == null || data.divisions.length < 2 || (m.division?.id ?? null) === div),
  );
  if (!elim.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.bracketWaiting}</div>;

  // round → instance → matches of that pairing
  const stages = new Map<number, Map<number, Match[]>>();
  for (const m of elim) {
    const byInst = stages.get(m.round) ?? new Map<number, Match[]>();
    byInst.set(m.instance ?? 1, [...(byInst.get(m.instance ?? 1) ?? []), m]);
    stages.set(m.round, byInst);
  }
  const stageName: Record<string, string> = { R16: t.stageR16, QF: t.stageQF, SF: t.stageSF, F: t.stageF };
  const rounds = [...stages.keys()].sort((a, b) => roundStage(a) - roundStage(b));

  return (
    <div className="space-y-4">
      <DivisionPicker data={data} value={div} onChange={setDiv} />
      {rounds.map((round) => (
        <section key={round} className="space-y-1.5">
          <h3 className="text-xs font-semibold text-muted-foreground">
            {stageName[ROUNDS[round]?.code ?? ""] ?? ROUNDS[round]?.code ?? `R${round}`}
          </h3>
          <ul className="space-y-1.5">
            {[...stages.get(round)!.entries()]
              .sort((a, b) => a[0] - b[0])
              .map(([inst, ms]) => {
                const games = [...ms].sort((a, b) => a.matchnum - b.matchnum);
                const first = games[0];
                // Wins per alliance colour across the pairing's games.
                const wins = new Map<string, number>();
                for (const g of games) {
                  if (!isScored(g)) continue;
                  const [a, b] = g.alliances;
                  if (!a || !b || (a.score ?? 0) === (b.score ?? 0)) continue;
                  const w = (a.score ?? 0) > (b.score ?? 0) ? a.color : b.color;
                  wins.set(w, (wins.get(w) ?? 0) + 1);
                }
                const best = Math.max(0, ...wins.values());
                const done = games.every(isScored) && best > 0;
                const ours = first.alliances.some((a) => (a.teams ?? []).some((x) => ourIds.has(x.team.id)));
                return (
                  <li
                    key={inst}
                    data-our-row={ours ? "" : undefined}
                    className={cn("rounded-md border px-2 py-1.5 text-sm", ours ? "state-active" : "state-past")}
                  >
                    <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="fact text-foreground">
                        {ROUNDS[round]?.code ?? `R${round}`} {inst}
                      </span>
                      {!isScored(games[games.length - 1]) && (
                        <span>{fmtTime(games[games.length - 1].started ?? games[games.length - 1].scheduled, t.locale)}</span>
                      )}
                    </div>
                    {first.alliances.map((a) => {
                      const won = done && (wins.get(a.color) ?? 0) === best;
                      return (
                        <div key={a.color} className="flex min-w-0 items-center gap-1 py-0.5">
                          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                            {(a.teams ?? []).map((x) => (
                              <ScopedChip
                                key={x.team.id}
                                id={x.team.id}
                                ctx={ctx}
                                variant="compact"
                                highlight={ourIds.has(x.team.id)}
                                alliance={toAlliance(a.color)}
                              />
                            ))}
                            {won && <Trophy className="h-4 w-4 shrink-0 text-primary" />}
                          </span>
                          {/* Every game's score for this alliance (best of 3 in finals). */}
                          <span className="flex shrink-0 gap-2">
                            {games.map((g) => {
                              const mine = g.alliances.find((x) => x.color === a.color);
                              const other = g.alliances.find((x) => x.color !== a.color);
                              const win = isScored(g) && (mine?.score ?? 0) > (other?.score ?? 0);
                              return (
                                <span
                                  key={g.id}
                                  className={cn(
                                    "fact w-8 text-right",
                                    !isScored(g)
                                      ? "text-muted-foreground"
                                      : win
                                        ? toAlliance(a.color) === "red"
                                          ? "font-bold text-alliance-red"
                                          : "font-bold text-alliance-blue"
                                        : "text-muted-foreground",
                                  )}
                                >
                                  {isScored(g) ? (mine?.score ?? 0) : "—"}
                                </span>
                              );
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
      <FindOursButton label={t.findOurs} deps={div} />
    </div>
  );
}

/* ───────────── VEX IQ finals ───────────── */

/**
 * VEX IQ teamwork finals (round 15): rank 1+2, 3+4 … play one match each,
 * highest score wins. Played → standings by score; not started → the pairs
 * the current ranking would give (projection).
 */
export function FinalsView({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const ctx = { data };
  const finals = (data.allMatches ?? []).filter(isElim);
  type Row = { key: string; ids: number[]; score: number | null; when: string | null };
  let rows: Row[];
  const projected = !finals.length;
  if (projected) {
    const ranked = [...data.rankings].sort((a, b) => a.rank - b.rank);
    rows = [];
    for (let i = 0; i + 1 < ranked.length && rows.length < 10; i += 2)
      rows.push({ key: `p${i}`, ids: [ranked[i].teamId, ranked[i + 1].teamId], score: null, when: null });
  } else {
    rows = finals
      .map((m) => ({
        key: String(m.id),
        ids: m.alliances.flatMap((a) => (a.teams ?? []).map((x) => x.team.id)),
        score: isScored(m) ? Math.max(...m.alliances.map((a) => a.score ?? 0)) : null,
        when: m.started ?? m.scheduled ?? null,
      }))
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  }
  if (!rows.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noRankings}</div>;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">{projected ? t.finalsProjected : t.finalsHint}</p>
      <ul className="space-y-1.5">
        {rows.map((r, i) => {
          const ours = r.ids.some((id) => ourIds.has(id));
          return (
            <li
              key={r.key}
              data-our-row={ours ? "" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm",
                ours ? "state-active" : "state-past",
              )}
            >
              <span className="fact w-9 shrink-0">{r.score != null ? t.place(i + 1) : `${i * 2 + 1}+${i * 2 + 2}`}</span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                {r.ids.map((id) => (
                  <ScopedChip key={id} id={id} ctx={ctx} variant="compact" highlight={ourIds.has(id)} />
                ))}
                {r.score != null && i === 0 && <Trophy className="h-4 w-4 shrink-0 text-primary" />}
              </span>
              <span className="fact shrink-0 text-right">
                {r.score != null ? r.score : r.when ? fmtTime(r.when, t.locale) : ""}
              </span>
            </li>
          );
        })}
      </ul>
      {projected && <p className="text-xs text-muted-foreground">{t.finalsHint}</p>}
      <FindOursButton label={t.findOurs} />
    </div>
  );
}

/* ───────────── All teams ───────────── */

/** Every registered team, by number; search by number, name or school. */
export function AllTeamsView({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const [q, setQ] = useState("");
  const ctx = { data };
  const rows = useMemo(
    () =>
      (data.roster ?? [])
        .map((r) => ({ ...r, ref: refOf(data.teamNames, r.teamId) }))
        .sort((a, b) => a.ref.number.localeCompare(b.ref.number, undefined, { numeric: true })),
    [data.roster, data.teamNames],
  );
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? rows.filter((r) =>
        [r.ref.number, r.ref.name, r.organization, r.city].some((v) => v?.toLowerCase().includes(needle)),
      )
    : rows;
  if (!rows.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noTeamsYet}</div>;
  return (
    <div className="space-y-2">
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.findPlaceholder} />
      <p className="text-xs text-muted-foreground">{t.teamCount(shown.length)}</p>
      <ul className="space-y-1">
        {shown.map((r) => (
          <li
            key={r.teamId}
            data-our-row={ourIds.has(r.teamId) ? "" : undefined}
            className={cn(
              "rounded-md border px-1.5 py-1.5 text-sm",
              ourIds.has(r.teamId) ? "state-active" : "border-transparent",
            )}
          >
            <ScopedChip id={r.teamId} ctx={ctx} />
            {(r.organization || r.city) && (
              <span className="mt-0.5 block truncate px-1 text-xs text-muted-foreground">
                {[r.organization, r.city].filter(Boolean).join(" · ")}
              </span>
            )}
          </li>
        ))}
      </ul>
      <FindOursButton label={t.findOurs} deps={needle} />
    </div>
  );
}

/* ───────────── Awards ───────────── */

/** Awards in the event's order; winners as chips, ours tinted, "not announced" until then. */
export function AwardsView({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const ctx = { data };
  const awards = data.awards ?? [];
  return (
    <div className="space-y-4">
      <ExcellenceWatch data={data} ourIds={ourIds} t={t} />
      {!awards.length && <div className="py-8 text-center text-sm text-muted-foreground">{t.noAwards}</div>}
      <ul className="space-y-1.5">
        {awards.map((a, i) => {
          const ours = a.teamIds.some((id) => ourIds.has(id));
          const done = a.teamIds.length > 0 || a.people.length > 0;
          return (
            <li
              key={`${a.title}:${i}`}
              data-our-row={ours ? "" : undefined}
              className={cn("rounded-md border px-2 py-2 text-sm", ours ? "state-active" : "border-transparent")}
            >
              <div className="flex items-start gap-1.5">
                <Trophy className={cn("mt-0.5 h-4 w-4 shrink-0", ours ? "text-primary" : "text-muted-foreground")} />
                <span className="min-w-0 flex-1 font-semibold">{a.title}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-5">
                {a.teamIds.map((id) => (
                  <ScopedChip key={id} id={id} ctx={ctx} highlight={ourIds.has(id)} />
                ))}
                {a.people.map((p) => (
                  <span key={p} className="text-sm">{p}</span>
                ))}
                {!done && <span className="text-xs text-muted-foreground">{t.awardPending}</span>}
              </div>
              {a.qualifies.length > 0 && (
                <p className="mt-1 pl-5 text-xs text-muted-foreground">
                  {t.qualifiesFor} {a.qualifies.join(", ")}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <FindOursButton label={t.findOurs} />
    </div>
  );
}

/**
 * Excellence Award performance gate for each of our teams (lib/excellence):
 * qualification rank, Robot Skills, coding skills — each top 50% of the
 * comparison group. Shows the position vs the cut line and, for skills,
 * how many points are still missing. Judged parts can't be checked here.
 */
function ExcellenceWatch({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const ctx = { data };
  const rows = excellenceRows(data, ourIds);
  if (!rows.length || !data.rankings.length) return null;
  const line = (label: string, g: Gate, skills: boolean, extra?: React.ReactNode) => (
    <div className="flex items-start gap-1.5">
      {g.ok ? (
        <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-result-win" />
      ) : (
        <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-result-loss" />
      )}
      <span className="min-w-0 flex-1">
        <span className="font-semibold">{label}</span>{" "}
        <span className="text-muted-foreground">{skills && g.pos == null ? t.exNotRun : t.exPos(g.pos, g.cut)}</span>
        {/* Score + runs used, so the coach sees how many tries are left. */}
        {extra && <span className="block text-xs text-muted-foreground">{extra}</span>}
        {!g.ok && g.need != null && g.pos != null && (
          <span className="block text-xs font-semibold text-primary">{t.exNeed(g.need)}</span>
        )}
      </span>
    </div>
  );
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">{t.exTitle}</h3>
      <p className="text-xs text-muted-foreground">{t.exHint}</p>
      <ul className="space-y-1.5">
        {rows.map((r) => {
          const all = r.qual.ok && r.skills.ok && r.coding.ok;
          const sk = data.skillsTable.find((x) => x.teamId === r.teamId);
          const skillsExtra = (
            <>
              {t.exScore(sk?.total ?? 0)} ·{" "}
              <span className="font-mono tabular-nums">
                <SkillsQuota d={sk?.driverAttempts ?? 0} p={sk?.programmingAttempts ?? 0} driver={sk?.driver} programming={sk?.programming} />
              </span>
            </>
          );
          const codingExtra = (
            <>
              {t.exScore(sk?.programming ?? 0)} · {t.exTries(sk?.programmingAttempts ?? 0)}
            </>
          );
          return (
            <li key={r.teamId} className={cn("space-y-1 rounded-md border px-2 py-2 text-sm", all ? "state-active" : "state-past")}>
              <ScopedChip id={r.teamId} ctx={ctx} />
              {r.group && <p className="text-xs text-muted-foreground">{t.exGroup(r.group)}</p>}
              {line(t.exQual, r.qual, false)}
              {line(t.exSkills, r.skills, true, skillsExtra)}
              {line(t.exCoding, r.coding, true, codingExtra)}
              {all && <p className="text-xs font-semibold text-result-win">{t.exAllPass}</p>}
            </li>
          );
        })}
      </ul>
      <div className="text-xs text-muted-foreground">
        <p>{t.exJudged}</p>
        <ul className="mt-1 space-y-0.5">
          {t.exJudgedItems.map((x) => (
            <li key={x}>• {x}</li>
          ))}
        </ul>
      </div>
      <Link href="/guide#excellence" className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
        <CircleHelp className="h-3.5 w-3.5" />
        {t.guideLink}
      </Link>
    </section>
  );
}

/**
 * Floating button: scroll to our team's row (rows marked data-our-row);
 * each tap jumps to the next of ours, then wraps around.
 */
function FindOursButton({ label, deps }: { label: string; deps?: unknown }) {
  const [i, setI] = useState(0);
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setCount(document.querySelectorAll("[data-our-row]").length);
      setI(0);
    });
    return () => cancelAnimationFrame(id);
  }, [deps]);
  if (!count) return null;
  const go = () => {
    const rows = document.querySelectorAll<HTMLElement>("[data-our-row]");
    const el = rows[i % rows.length];
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setI((n) => (n + 1) % rows.length);
  };
  return (
    <button
      type="button"
      onClick={go}
      className="fixed bottom-24 right-4 z-30 inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold leading-none text-primary-foreground shadow-lg"
    >
      <LocateFixed className="h-4 w-4 shrink-0" />
      <span>{label}</span>
      {/* Same font + size as the label so both sit on one line. */}
      {count > 1 && <span className="tabular-nums opacity-80">{(i % count) + 1}/{count}</span>}
    </button>
  );
}
