"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Input } from "@/components/ui/input";
import { ErrorAlert } from "@/components/ui/error-alert";
import { LoadingState } from "@/components/ui/loading-state";
import { TeamChip } from "@/components/TeamChip";
import { useMonitorText } from "@/lib/i18n/monitor";
import { readLocal, writeLocal } from "@/lib/school-match";
import type { TeamSearchResult } from "@/app/api/school/team-search/route";
import { EventRow } from "./SchoolEventsView";
import { ProgramLogo } from "./parts";

const RECENT_KEY = "vex-scout:recent-teams";

/**
 * "Teams" tab: type any team number (no league to pick — IQ/V5 is found
 * automatically) → its events this season (live first). Tapping an event
 * opens the same live event screen as the school monitor, following that
 * team. Recent searches stay on this device.
 */
export function FindTeamView() {
  const { t } = useMonitorText();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<TeamSearchResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setRecent(readLocal<string[]>(RECENT_KEY) ?? []);
      // /find?q=2989A (from Favorites) → search straight away.
      const q0 = new URLSearchParams(window.location.search).get("q");
      if (q0) void search(q0);
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = async (raw: string) => {
    const n = raw.trim().toUpperCase();
    if (!n) return;
    setQ(n);
    setLoading(true);
    setError(null);
    try {
      const r = await fetch(`/api/school/team-search?number=${encodeURIComponent(n)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Not found");
      setResults(j.results);
      const next = [n, ...recent.filter((x) => x !== n)].slice(0, 8);
      setRecent(next);
      writeLocal(RECENT_KEY, next);
    } catch (e) {
      setResults(null);
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      <AppHeader title={t.findTitle} />

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search(q);
        }}
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value.toUpperCase())}
            placeholder={t.findPlaceholder}
            inputMode="text"
            autoCapitalize="characters"
            spellCheck={false}
            className="pl-9"
          />
        </div>
      </form>

      {recent.length > 0 && !results && !loading && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{t.recent}</span>
          {recent.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => void search(n)}
              className="fact rounded-full border border-border bg-card px-3 py-1 text-muted-foreground hover:text-foreground"
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            aria-label="clear"
            onClick={() => {
              setRecent([]);
              writeLocal(RECENT_KEY, []);
            }}
            className="text-muted-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading && <LoadingState size="md" label={t.loading} />}
      {error && <ErrorAlert message={error} size="md" />}

      {results?.map(({ team, events }) => (
        <section key={`${team.program}:${team.id}`} className="space-y-2" data-program={team.program}>
          <div className="flex items-center gap-2">
            <ProgramLogo program={team.program} className="h-6" />
            <TeamChip team={{ number: team.number, name: team.teamName, country: team.country }} variant="plain" />
          </div>
          {team.organization && <div className="text-xs text-muted-foreground">{team.organization}</div>}
          {events.length ? (
            // Live / upcoming first, then a "Past events" heading.
            [
              { key: "now", label: null, list: events.filter((e) => e.timing !== "past") },
              { key: "past", label: t.pastEventsTitle, list: events.filter((e) => e.timing === "past") },
            ]
              .filter((g) => g.list.length)
              .map((g) => (
                <div key={g.key} className="space-y-1.5">
                  {g.label && <h3 className="pt-2 text-sm font-semibold text-muted-foreground">{g.label}</h3>}
                  <ul className="space-y-2">
                    {g.list.map((e) => (
                      <EventRow
                        key={e.event.id}
                        item={e}
                        href={`/school/${e.event.id}?track=${encodeURIComponent(team.number)}`}
                        t={t}
                      />
                    ))}
                  </ul>
                </div>
              ))
          ) : (
            <div className="py-6 text-center text-sm text-muted-foreground">{t.noEvents}</div>
          )}
        </section>
      ))}
    </div>
  );
}
