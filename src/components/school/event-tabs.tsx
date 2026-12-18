"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, LocateFixed, MapPin, Trophy } from "lucide-react";
import { TeamChip } from "@/components/TeamChip";
import { cn } from "@/lib/utils";
import { toAlliance } from "@/lib/alliance";
import { useNow } from "@/hooks/useNow";
import type { MonitorText } from "@/lib/i18n/monitor";
import type { Match } from "@/lib/robotevents/schemas";
import type { SchoolEventDetail, TeamAtEvent } from "@/lib/school";
import { FilterPills } from "@/components/ui/filter-pills";
import { Input } from "@/components/ui/input";
import { fmtRecord, fmtRelDay, rankColClass, fmtTime, fmtUntil, isCoop, matchLabel, matchStarted, playOrder, sideOf } from "@/lib/school-match";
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
      team={bare ? { ...ref, rank: null, record: null } : ref}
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

function DivisionPicker({
  data,
  value,
  onChange,
}: {
  data: SchoolEventDetail;
  value: number | null;
  onChange: (v: number) => void;
}) {
  const divs = data.divisions.filter((d) => d.total > 0);
  if (divs.length < 2) return null;
  return (
    <FilterPills<number | null>
      options={divs.map((d) => ({ value: d.id, label: d.name }))}
      value={value}
      onChange={(v) => v != null && onChange(v)}
    />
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
  const rows = data.rankings.filter((r) => div == null || r.divisionId === div);
  const rankCol = rankColClass(Math.max(0, ...rows.map((r) => r.rank)));
  const ctx = { data };
  if (!data.rankings.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noRankings}</div>;
  return (
    <div className="space-y-2">
      <DivisionPicker data={data} value={div} onChange={setDiv} />
      <ul className="space-y-1">
        {rows.map((r) => (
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
                {coop ? (r.avgPoints != null ? r.avgPoints.toFixed(1) : "—") : fmtRecord({ w: r.wins, l: r.losses, t: r.ties })}
              </span>
              <span className="block text-[11px] text-muted-foreground">
                {t.played} <span className="font-mono tabular-nums">{r.played}/{r.total}</span>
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
      <p className="text-xs text-muted-foreground">{coop ? t.rankHintIQ : t.rankHintV5}</p>
      <FindOursButton label={t.findOurs} deps={div} />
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
  if (!rows.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noSkills}</div>;
  const rankCol = rankColClass(Math.max(0, ...rows.map((r) => r.rank ?? 0)));
  return (
    <div className="space-y-2">
      <ul className="space-y-1">
        {rows.map((r) => (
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
      <FindOursButton label={t.findOurs} />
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
      <DivisionPicker data={data} value={div} onChange={setDiv} />
      <FilterPills<boolean>
        options={[
          { value: false, label: t.all, count: inDiv.length },
          { value: true, label: t.ourMatches, count: inDiv.filter(hasOurs).length },
        ]}
        value={oursOnly}
        onChange={setOursOnly}
      />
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
  if (!awards.length) return <div className="py-8 text-center text-sm text-muted-foreground">{t.noAwards}</div>;
  return (
    <div className="space-y-2">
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
