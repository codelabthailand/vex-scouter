"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Loader2,
  RefreshCw,
  School,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { Stat } from "@/components/ui/stat";
import { leagueFromProgram } from "@/lib/league";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import type { ProgramCode } from "@/lib/robotevents/programs";
import type { Award } from "@/lib/robotevents/schemas";
import { SCHOOL_NAME, SCHOOL_PREFIXES } from "@/lib/school";
import type { SchoolTeam } from "@/app/api/school/teams/route";

const PROGRAM_LABEL: Record<string, string> = {
  V5RC: "VEX V5",
  VIQRC: "VEX IQ",
};
const PROGRAM_ORDER: ProgramCode[] = ["VIQRC", "V5RC"];

// Subset of /api/team-profile we use here.
type Profile = {
  season: { id: number; name: string };
  totalAwards: number;
  totalEvents: number;
  bestSkillsScore: number | null;
  bestEventRank: number | null;
  events: {
    event: { id: number; name: string; start?: string | null };
    rank: number | null;
    awards: Award[];
  }[];
};

type ProfileState = { status: "loading" } | { status: "error" } | ({ status: "ok" } & Profile);

function normalizeOrg(org: string | null | undefined): string {
  return (org ?? "").toLowerCase().replace(/[\s,.]+/g, " ").trim();
}
const HOME_ORG = normalizeOrg(SCHOOL_NAME);

function compareTeamNumber(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true });
}

function isUpcoming(start?: string | null): boolean {
  if (!start) return false;
  // Keep events starting today or later (start is an ISO timestamp).
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  return new Date(start).getTime() >= day.getTime();
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function SchoolView() {
  return <SchoolDashboard />;
}

/* ─────────────────────── Dashboard ─────────────────────── */

function SchoolDashboard() {
  const [teams, setTeams] = useState<SchoolTeam[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Record<string, ProfileState>>({});
  const [reloadKey, setReloadKey] = useState(0);

  // 1) Roster: every team under our number prefixes (lib/school.ts).
  useEffect(() => {
    let cancelled = false;
    setTeams(null);
    setError(null);
    fetch("/api/school/teams")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Failed to load teams");
        return j.teams as SchoolTeam[];
      })
      .then((all) => {
        if (cancelled) return;
        setTeams([...all].sort((a, b) => compareTeamNumber(a.number, b.number)));
      })
      .catch((e) => !cancelled && setError((e as Error).message));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // Registered this season = our active teams; the rest are old/lapsed numbers.
  const active = useMemo(() => (teams ?? []).filter((t) => t.registered), [teams]);
  const inactive = useMemo(() => (teams ?? []).filter((t) => !t.registered), [teams]);

  // 2) Season stats per active team, 2 at a time (RobotEvents rate limit).
  useEffect(() => {
    if (!active.length) return;
    let cancelled = false;
    const key = (t: SchoolTeam) => `${t.program}:${t.number}`;
    setProfiles(Object.fromEntries(active.map((t) => [key(t), { status: "loading" } as ProfileState])));
    void mapWithConcurrency(active, 2, async (t) => {
      let state: ProfileState;
      try {
        const r = await fetch(
          `/api/team-profile?team=${encodeURIComponent(t.number)}&program=${t.program}`,
        );
        if (!r.ok) throw new Error();
        state = { status: "ok", ...((await r.json()) as Profile) };
      } catch {
        state = { status: "error" };
      }
      if (!cancelled) setProfiles((p) => ({ ...p, [key(t)]: state }));
    });
    return () => {
      cancelled = true;
    };
  }, [active]);

  const byProgram = useMemo(() => {
    const m = new Map<ProgramCode, SchoolTeam[]>();
    for (const t of active) {
      const arr = m.get(t.program) ?? [];
      arr.push(t);
      m.set(t.program, arr);
    }
    return PROGRAM_ORDER.filter((p) => m.has(p)).map((p) => [p, m.get(p)!] as const);
  }, [active]);

  const loaded = Object.values(profiles).filter((p) => p.status !== "loading").length;
  const okProfiles = Object.values(profiles).filter(
    (p): p is { status: "ok" } & Profile => p.status === "ok",
  );

  const totals = useMemo(() => {
    let events = 0;
    let awards = 0;
    let quals = 0;
    for (const p of okProfiles) {
      events += p.totalEvents;
      awards += p.totalAwards;
      for (const e of p.events)
        for (const a of e.awards) if (a.qualifications?.length) quals++;
    }
    return { events, awards, quals };
  }, [okProfiles]);

  // Upcoming events across all our teams, one row per event.
  const upcoming = useMemo(() => {
    const m = new Map<number, { id: number; name: string; start?: string | null; teams: SchoolTeam[]; program: ProgramCode; seasonId: number }>();
    for (const t of active) {
      const p = profiles[`${t.program}:${t.number}`];
      if (p?.status !== "ok") continue;
      for (const e of p.events) {
        if (!isUpcoming(e.event.start)) continue;
        const row = m.get(e.event.id) ?? {
          ...e.event,
          teams: [],
          program: t.program,
          seasonId: p.season.id,
        };
        row.teams.push(t);
        m.set(e.event.id, row);
      }
    }
    return [...m.values()].sort(
      (a, b) => new Date(a.start ?? 0).getTime() - new Date(b.start ?? 0).getTime(),
    );
  }, [active, profiles]);

  const header = (
    <div className="flex justify-end">
      <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
        <RefreshCw className="h-4 w-4" /> Refresh
      </Button>
    </div>
  );

  if (error) {
    return (
      <div className="space-y-4">
        {header}
        <ErrorAlert message={error} size="md" />
      </div>
    );
  }
  if (!teams) {
    return (
      <div className="space-y-4">
        {header}
        <LoadingState size="md" label="Loading your teams…" />
      </div>
    );
  }
  if (!teams.length) {
    return (
      <div className="space-y-4">
        {header}
        <EmptyState
          icon={<School className="h-8 w-8" />}
          title="No teams found."
          description={`Team numbers are set in lib/school.ts (${SCHOOL_PREFIXES.flatMap((p) => p.prefixes).join(", ")}).`}
        />
      </div>
    );
  }

  const v5 = active.filter((t) => t.program === "V5RC").length;
  const iq = active.length - v5;
  const pending = loaded < active.length;

  return (
    <div className="space-y-5">
      {header}

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <KpiTile label="Active teams" value={active.length} hint={[iq && `IQ ${iq}`, v5 && `V5 ${v5}`].filter(Boolean).join(" · ")} />
        <KpiTile label="Event entries" value={totals.events} loading={pending} />
        <KpiTile label="Awards" value={totals.awards} loading={pending} />
        <KpiTile label="Qualifying awards" value={totals.quals} loading={pending} />
      </section>

      {pending && (
        <LoadingState label={`Loading season stats… ${loaded}/${active.length}`} />
      )}

      {upcoming.length > 0 && (
        <section className="rounded-lg border border-border bg-card">
          <header className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
            <Calendar className="h-4 w-4 text-brand-orange" />
            <span className="text-sm font-semibold">Upcoming events</span>
            <span className="text-xs text-muted-foreground">{upcoming.length}</span>
          </header>
          <ul className="divide-y divide-border/50">
            {upcoming.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/events/${e.id}?program=${e.program}&season=${e.seasonId}`}
                  className="flex flex-col gap-1.5 px-3 py-2.5 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-3"
                >
                  <span className="w-28 shrink-0 font-mono text-sm text-muted-foreground">
                    {fmtDate(e.start)}
                  </span>
                  <span className="min-w-0 flex-1 text-sm">{e.name}</span>
                  <span className="flex flex-wrap gap-1">
                    {e.teams.map((t) => (
                      <Badge key={t.id} variant="brand" className="font-mono">
                        {t.number}
                      </Badge>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {byProgram.map(([program, list]) => (
        <section key={program} className="rounded-lg border border-border bg-card">
          <header className="flex items-center gap-2 border-b border-border/60 px-3 py-2">
            <Badge variant="brand" className="text-[10px]">
              {PROGRAM_LABEL[program] ?? program}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {list.length} team{list.length !== 1 ? "s" : ""}
            </span>
          </header>
          <ul className="divide-y divide-border/50">
            {list.map((t) => (
              <TeamRow
                key={t.id}
                team={t}
                profile={profiles[`${t.program}:${t.number}`]}
                showOrg={normalizeOrg(t.organization) !== HOME_ORG}
              />
            ))}
          </ul>
        </section>
      ))}

      {inactive.length > 0 && (
        <details className="rounded-lg border border-border bg-card">
          <summary className="cursor-pointer select-none px-3 py-2 text-sm text-muted-foreground">
            Not registered this season · {inactive.length} team{inactive.length !== 1 ? "s" : ""}
          </summary>
          <ul className="divide-y divide-border/50 border-t border-border/60">
            {inactive.map((t) => (
              <li key={t.id} className="flex flex-wrap items-baseline gap-x-2 px-3 py-2">
                <span className="font-mono text-sm font-bold text-muted-foreground">{t.number}</span>
                <span className="text-sm text-muted-foreground">{t.teamName ?? "—"}</span>
                <Badge variant="outline" className="text-[10px]">
                  {PROGRAM_LABEL[t.program] ?? t.program}
                </Badge>
                {normalizeOrg(t.organization) !== HOME_ORG && t.organization && (
                  <span className="text-xs text-muted-foreground">· {t.organization}</span>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function KpiTile({
  label,
  value,
  hint,
  loading,
}: {
  label: string;
  value: number;
  hint?: string;
  loading?: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="font-mono text-2xl font-bold">{value}</span>
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
      </div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

function TeamRow({
  team,
  profile,
  showOrg,
}: {
  team: SchoolTeam;
  profile: ProfileState | undefined;
  showOrg: boolean;
}) {
  const league = leagueFromProgram(team.program);
  const ok = profile?.status === "ok" ? profile : null;
  const params = new URLSearchParams({ team: team.number });
  if (ok) params.set("season", String(ok.season.id));
  const href = league ? `/${league}?${params.toString()}` : null;

  const next = ok?.events
    .filter((e) => isUpcoming(e.event.start))
    .sort((a, b) => new Date(a.event.start ?? 0).getTime() - new Date(b.event.start ?? 0).getTime())[0];
  const quals = ok
    ? ok.events.flatMap((e) => e.awards).filter((a) => a.qualifications?.length).length
    : 0;

  const body = (
    <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 sm:flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-mono text-sm font-bold text-primary">{team.number}</span>
          <span className="truncate text-sm">{team.teamName ?? "—"}</span>
          {team.grade && (
            <Badge variant="muted" className="text-[10px]">
              {team.grade}
            </Badge>
          )}
          {quals > 0 && (
            <Badge variant="gold" className="text-[10px]">
              <Trophy className="h-3 w-3" /> Qualified
            </Badge>
          )}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {[
            showOrg ? team.organization : null,
            next ? `Next: ${fmtDate(next.event.start)} · ${next.event.name}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || " "}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3 text-[11px]">
        {!profile || profile.status === "loading" ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : ok ? (
          <>
            <Stat label="Events" value={ok.totalEvents || "—"} />
            <Stat label="Awards" value={ok.totalAwards || "—"} />
            <Stat label="Skills" value={ok.bestSkillsScore ?? "—"} />
            <Stat label="Best rank" value={ok.bestEventRank ?? "—"} />
          </>
        ) : (
          <span className="text-xs italic text-muted-foreground">no data</span>
        )}
      </div>
    </div>
  );

  return (
    <li>
      {href ? (
        <Link href={href} className="block transition-colors hover:bg-muted/40">
          {body}
        </Link>
      ) : (
        body
      )}
    </li>
  );
}
