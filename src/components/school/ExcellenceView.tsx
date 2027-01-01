"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CircleCheck, CircleHelp, CircleX, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { FilterPills } from "@/components/ui/filter-pills";
import { excellenceContenders, excellenceRows, type ExcellenceRow, type Gate } from "@/lib/excellence";
import type { MonitorText } from "@/lib/i18n/monitor";
import type { SchoolEventDetail } from "@/lib/school";
import { SkillsQuota } from "./match-parts";
import { FindOursButton, ScopedChip } from "./event-tabs";

/*
 * "Who can win Excellence" (owner, 1 Jan 2027): every team at the event that
 * meets the three performance criteria right now, those one short of it, and
 * our own teams in detail. Worked out from the event data on screen, so it
 * moves with every refresh (30 s while live). Rules: lib/excellence.
 */

type Show = "pass" | "close" | "ours";

export function ExcellenceView({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const [show, setShow] = useState<Show>("pass");
  const found = useMemo(() => excellenceContenders(data), [data]);
  if (!found) return <div className="py-8 text-center text-sm text-muted-foreground">{t.exNotStarted}</div>;
  const rows = show === "close" ? found.close : found.pass;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t.exHint}</p>
      <FilterPills<Show>
        options={[
          { value: "pass", label: t.exPass, count: found.pass.length },
          { value: "close", label: t.exClose, count: found.close.length },
          { value: "ours", label: t.tabTeams, count: ourIds.size },
        ]}
        value={show}
        onChange={setShow}
      />
      {show === "ours" ? (
        <OurTeams data={data} ourIds={ourIds} t={t} />
      ) : rows.length ? (
        <>
          <ul className="space-y-2">
            {rows.map((r) => (
              <Contender key={r.teamId} r={r} data={data} ours={ourIds.has(r.teamId)} won={found.winners.has(r.teamId)} t={t} />
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t.exOrder}</p>
        </>
      ) : (
        <div className="py-6 text-center text-sm text-muted-foreground">{t.exNone}</div>
      )}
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
      <FindOursButton label={t.findOurs} deps={show} />
    </div>
  );
}

/**
 * How many of the three a team that passed is in the top 3 of. A fact, not a
 * chance: predictions name the wrong team more than half the time
 * (project/knowledge/excellence-study.md). None → no badge.
 */
function Top3Badge({ r, t }: { r: ExcellenceRow; t: MonitorText }) {
  if (!r.top3 || !(r.qual.ok && r.skills.ok && r.coding.ok)) return null;
  return <Badge variant={r.top3 === 3 ? "gold" : "default"}>{t.exTop3(r.top3)}</Badge>;
}

/** One team: name, then the three criteria side by side (position / worst position that passes). */
function Contender({ r, data, ours, won, t }: { r: ExcellenceRow; data: SchoolEventDetail; ours: boolean; won: boolean; t: MonitorText }) {
  const sk = data.skillsTable.find((x) => x.teamId === r.teamId);
  const cell = (label: string, g: Gate, points?: number) => (
    <div className="min-w-0">
      <div className="truncate text-xs text-muted-foreground">{label}</div>
      <div className="flex items-center gap-1">
        {g.ok ? (
          <CircleCheck className="h-4 w-4 shrink-0 text-result-win" />
        ) : (
          <CircleX className="h-4 w-4 shrink-0 text-result-loss" />
        )}
        <span className="whitespace-nowrap font-mono text-base font-bold tabular-nums">
          {g.pos ?? "—"}
          <span className="text-xs font-normal text-muted-foreground">/{g.cut}</span>
        </span>
      </div>
      {!g.ok && g.need != null ? (
        <div className="text-xs font-semibold text-primary">{t.exNeed(g.need)}</div>
      ) : (
        points != null && <div className="text-xs text-muted-foreground">{t.exScore(points)}</div>
      )}
    </div>
  );
  return (
    <li data-our-row={ours ? "" : undefined} className={cn("space-y-2 rounded-lg border p-3", ours ? "state-active" : "border-border")}>
      <div className="flex flex-wrap items-center gap-2">
        <ScopedChip id={r.teamId} ctx={{ data }} bare />
        {won && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-result-win">
            <Trophy className="h-3.5 w-3.5" />
            {t.exWon}
          </span>
        )}
        <Top3Badge r={r} t={t} />
        {r.group && <span className="text-xs text-muted-foreground">{r.group}</span>}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {cell(t.exQualShort, r.qual)}
        {cell(t.tabSkills, r.skills, sk?.total ?? 0)}
        {cell("Coding", r.coding, sk?.programming ?? 0)}
      </div>
    </li>
  );
}

/**
 * Excellence Award performance gate for each of our teams (lib/excellence):
 * qualification rank, Robot Skills, coding skills — each top 40% of the
 * comparison group. Shows the position vs the cut line and, for skills,
 * how many points are still missing. Judged parts can't be checked here.
 */
function OurTeams({ data, ourIds, t }: { data: SchoolEventDetail; ourIds: Set<number>; t: MonitorText }) {
  const ctx = { data };
  const rows = excellenceRows(data, ourIds);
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
          <li key={r.teamId} data-our-row="" className={cn("space-y-1 rounded-md border px-2 py-2 text-sm", all ? "state-active" : "state-past")}>
            <div className="flex flex-wrap items-center gap-2">
              <ScopedChip id={r.teamId} ctx={ctx} />
              <Top3Badge r={r} t={t} />
            </div>
            {r.group && <p className="text-xs text-muted-foreground">{t.exGroup(r.group)}</p>}
            {line(t.exQual, r.qual, false)}
            {line(t.exSkills, r.skills, true, skillsExtra)}
            {line(t.exCoding, r.coding, true, codingExtra)}
            {all && <p className="text-xs font-semibold text-result-win">{t.exAllPass}</p>}
          </li>
        );
      })}
    </ul>
  );
}
