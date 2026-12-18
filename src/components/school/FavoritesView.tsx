"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Star } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { EmptyState } from "@/components/ui/empty-state";
import { TeamChip } from "@/components/TeamChip";
import { useWatchlist, type WatchedTeam } from "@/lib/watchlist";
import { useMonitorText } from "@/lib/i18n/monitor";
import type { ProgramCode } from "@/lib/robotevents/programs";
import { mapWithConcurrency } from "@/lib/robotevents/pool";
import { favKey, prefetchFavStats, readFavStats, type FavStats } from "@/lib/fav-stats";
import { LiveDot, ProgramLogo } from "./parts";
import { cn } from "@/lib/utils";
import { fmtRange } from "@/lib/school-match";

/**
 * Favorites (phone-app screen, shared parts): starred teams grouped by
 * program (IQ blue / V5 red), each row = flag · number · name + season
 * best skills / best event rank / awards. Tap → that team in "Teams" (its events).
 * Star a team from its team screen.
 */
export function FavoritesView() {
  const { t } = useMonitorText();
  const { items: stored } = useWatchlist();
  // The watchlist lives in localStorage — render it only after mount so the
  // server HTML (empty) matches the first client render (no hydration error).
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const items = useMemo(() => (mounted ? stored : []), [mounted, stored]);
  const [stats, setStats] = useState<Record<string, FavStats>>({});

  const groups = useMemo(() => {
    const m = new Map<string, WatchedTeam[]>();
    for (const it of items) m.set(it.program, [...(m.get(it.program) ?? []), it]);
    return [...m.entries()].sort(([a], [b]) => (a === "VIQRC" ? -1 : b === "VIQRC" ? 1 : 0));
  }, [items]);

  // Stored stats paint instantly; stale ones refresh in the background.
  useEffect(() => {
    if (!mounted) return;
    const stored = readFavStats();
    const id = requestAnimationFrame(() =>
      setStats(stored),
    );
    let off = false;
    void mapWithConcurrency(items, 2, async (it) => {
      const d = await prefetchFavStats(it.program, it.teamNumber);
      if (d && !off) setStats((cur) => ({ ...cur, [favKey(it.program, it.teamNumber)]: d }));
    });
    return () => {
      off = true;
      cancelAnimationFrame(id);
    };
  }, [items, mounted]);

  return (
    <div className="space-y-4">
      <AppHeader title={t.favorites} />
      {mounted && !items.length && <EmptyState icon={<Star className="h-8 w-8" />} title={t.favoritesEmpty} />}
      {groups.map(([program, list]) => (
        <section key={program} data-program={program} className="space-y-1.5">
          <ProgramLogo program={program as ProgramCode} className="h-6" />
          <ul className="space-y-1.5">
            {list.map((it) => {
              const entry = stats[favKey(program, it.teamNumber)];
              const r = entry?.data;
              const evs = entry?.events ?? [];
              const current = evs.find((e) => e.timing === "live") ?? evs.find((e) => e.timing === "upcoming");
              const pastCount = evs.filter((e) => e.timing === "past").length;
              return (
                <li key={it.teamNumber} className="space-y-2 rounded-lg border border-border bg-card px-3 py-2">
                  <Link href={`/find?q=${encodeURIComponent(it.teamNumber)}`} className="flex items-center gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <TeamChip
                        team={{
                          number: it.teamNumber,
                          name: r?.team.team_name ?? it.teamName,
                          country: r?.team.location?.country,
                        }}
                        variant="plain"
                      />
                      <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                        <span>
                          {t.skills} <b className="fact text-foreground">{r?.bestSkillsScore ?? "—"}</b>
                        </span>
                        <span>
                          {t.bestRank} <b className="fact text-foreground">{r?.bestEventRank ? `#${r.bestEventRank}` : "—"}</b>
                        </span>
                        <span>
                          {t.awards} <b className="fact text-foreground">{r?.totalAwards ?? "—"}</b>
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                  </Link>
                  {/* The event that matters now: live, else the next one. */}
                  {current && (
                    <Link
                      href={`/school/${current.event.id}?track=${encodeURIComponent(it.teamNumber)}`}
                      className={cn(
                        "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm",
                        current.timing === "live" ? "state-active" : "state-future",
                      )}
                    >
                      {current.timing === "live" ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground">
                          <LiveDot /> {t.live}
                        </span>
                      ) : (
                        <span className="shrink-0 font-semibold">{fmtRange(current.event.start, current.event.end, t.locale)}</span>
                      )}
                      <span className="min-w-0 flex-1 truncate">{current.event.name}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  )}
                  {pastCount > 0 && (
                    <Link
                      href={`/find?q=${encodeURIComponent(it.teamNumber)}`}
                      className="inline-block text-xs text-muted-foreground hover:text-foreground"
                    >
                      {t.pastEvents(pastCount)} →
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
