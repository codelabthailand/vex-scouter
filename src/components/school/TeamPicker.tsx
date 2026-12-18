"use client";

import { useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { TeamChip } from "@/components/TeamChip";
import { useFavorites } from "@/lib/favorites";
import { prefetchFavStats } from "@/lib/fav-stats";
import { useMonitorText } from "@/lib/i18n/monitor";
import type { ProgramCode } from "@/lib/robotevents/programs";
import { SCHOOL_PROGRAMS, type SchoolTeam } from "@/lib/school";
import type { TeamSearchResult } from "@/app/api/school/team-search/route";
import { ProgramLogo } from "./parts";

/**
 * Manage the favorites list (THE followed teams for the whole app):
 * current teams with ✕, search a number → +, "add all CodeLab teams".
 * Used by the first-run setup (/welcome) and Settings.
 */
export function TeamPicker() {
  const { t } = useMonitorText();
  const { items, toggle, remove, has } = useFavorites();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<SchoolTeam[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = (tm: SchoolTeam) => {
    if (has(tm.number, tm.program)) return;
    toggle({ teamId: tm.id, teamNumber: tm.number, teamName: tm.teamName, program: tm.program });
    void prefetchFavStats(tm.program, tm.number); // events in the background
  };

  const search = async () => {
    const n = q.trim().toUpperCase();
    if (!n) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/school/team-search?number=${encodeURIComponent(n)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Not found");
      setFound((j.results as TeamSearchResult[]).map((x) => x.team));
    } catch (e) {
      setFound([]);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const addCodelab = async () => {
    setBusy(true);
    try {
      const j = await fetch("/api/school/roster").then((r) => r.json());
      for (const tm of (j.teams ?? []) as SchoolTeam[]) add(tm);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value.toUpperCase())}
          placeholder={t.findPlaceholder}
          autoCapitalize="characters"
          spellCheck={false}
          className="pl-9"
        />
      </form>

      {error && <p className="text-sm text-muted-foreground">{error}</p>}
      {found.map((tm) => (
        <div key={`${tm.program}:${tm.id}`} data-program={tm.program} className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
          <ProgramLogo program={tm.program} className="h-5" />
          <TeamChip team={{ number: tm.number, name: tm.teamName, country: tm.country }} variant="plain" className="flex-1" />
          <button
            type="button"
            onClick={() => add(tm)}
            disabled={has(tm.number, tm.program)}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:bg-muted disabled:text-muted-foreground"
          >
            {has(tm.number, tm.program) ? (
              <>
                <Check className="h-4 w-4" /> {t.added}
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" /> {t.add}
              </>
            )}
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={() => void addCodelab()}
        disabled={busy}
        className="w-full rounded-lg border border-dashed border-border px-3 py-2 text-sm font-semibold text-primary disabled:opacity-50"
      >
        + {t.addCodelab}
      </button>

      {SCHOOL_PROGRAMS.map((p) => {
        const list = items.filter((it) => it.program === p.program);
        if (!list.length) return null;
        return (
          <div key={p.program} data-program={p.program} className="space-y-1.5">
            <ProgramLogo program={p.program as ProgramCode} className="h-5" />
            <div className="flex flex-wrap gap-1.5">
              {list.map((it) => (
                <span key={it.teamNumber} className="inline-flex items-center gap-1 rounded-md border border-border bg-card py-0.5 pl-1 pr-0.5">
                  <TeamChip team={{ number: it.teamNumber, name: it.teamName }} variant="plain" />
                  <button
                    type="button"
                    aria-label="remove"
                    onClick={() => remove(it.teamNumber, it.program)}
                    className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
