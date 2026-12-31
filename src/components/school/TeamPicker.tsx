"use client";

import { useEffect, useState } from "react";
import { Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useFavorites } from "@/lib/favorites";
import { loadCodelabTeams, storedCodelabTeams } from "@/lib/codelab-teams";
import { useMonitorText } from "@/lib/i18n/monitor";
import { SCHOOL_PROGRAMS, type SchoolTeam } from "@/lib/school";
import type { TeamSearchResult } from "@/app/api/school/team-search/route";
import type { ProgramCode } from "@/lib/robotevents/programs";
import { ProgramLogo } from "./parts";

type PickTeam = { id: number | null; number: string; teamName: string | null; program: string; grade?: string | null };

const input = (x: PickTeam) => ({ teamId: x.id, teamNumber: x.number, teamName: x.teamName, program: x.program });

/**
 * Pick the followed teams by tapping: every CodeLab team as a card, so nobody
 * needs to know a number. Other schools' teams: search by number below.
 * A tap applies at once (favorites = THE followed list of the whole app).
 */
export function TeamPicker() {
  const { t } = useMonitorText();
  const { items, mounted, toggle, has, addMany, removeMany } = useFavorites();
  const [roster, setRoster] = useState<SchoolTeam[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let off = false;
    const id = requestAnimationFrame(() => {
      const stored = storedCodelabTeams();
      if (stored.length) setRoster((cur) => cur ?? stored);
    });
    loadCodelabTeams()
      .then((teams) => !off && setRoster(teams))
      .catch(() => !off && setFailed(true));
    return () => {
      off = true;
      cancelAnimationFrame(id);
    };
  }, []);

  const teams = roster ?? [];
  const all = teams.length > 0 && teams.every((x) => has(x.number, x.program));
  // Followed teams that are not in the CodeLab list (other schools, not registered yet).
  const others: PickTeam[] = items
    .filter((it) => !teams.some((x) => x.number === it.teamNumber && x.program === it.program))
    .map((it) => ({ id: it.teamId, number: it.teamNumber, teamName: it.teamName, program: it.program }));

  const card = (x: PickTeam) => {
    const on = has(x.number, x.program);
    return (
      <button key={`${x.program}:${x.number}`} type="button" aria-pressed={on} onClick={() => toggle(input(x))} className="team-pick">
        <span className="font-mono text-xl font-bold leading-tight">{x.number}</span>
        <span className="line-clamp-1 w-full text-sm">{x.teamName}</span>
        <span className="text-xs text-muted-foreground">{t.grade(x.grade ?? null)}</span>
        {on && (
          <span className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="h-4 w-4" />
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t.pickIntro}</p>
        {teams.length > 0 && (
          <button
            type="button"
            onClick={() => (all ? removeMany(teams.map(input)) : addMany(teams.map(input)))}
            className="min-h-11 shrink-0 text-sm font-semibold text-primary"
          >
            {all ? t.pickNone : t.pickAll}
          </button>
        )}
      </div>

      {(!mounted || (!roster && !failed)) && (
        <div className="grid grid-cols-2 gap-2.5">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-lg" />
          ))}
        </div>
      )}
      {failed && !roster && <p className="app-card px-4 py-3 text-sm">{t.pickFailed}</p>}

      {mounted &&
        SCHOOL_PROGRAMS.map(({ program }) => {
          const list = teams.filter((x) => x.program === program);
          if (!list.length) return null;
          return (
            <section key={program} data-program={program} className="space-y-2">
              <ProgramLogo program={program} className="h-7" />
              <div className="grid grid-cols-2 gap-2.5">{list.map(card)}</div>
            </section>
          );
        })}

      <OtherTeams followed={roster || failed ? others : []} card={card} />
    </div>
  );
}

/** Any team in the world by its number; the ones already followed stay listed here. */
function OtherTeams({ followed, card }: { followed: PickTeam[]; card: (x: PickTeam) => React.ReactNode }) {
  const { t } = useMonitorText();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<SchoolTeam[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = async () => {
    const n = q.trim().toUpperCase();
    if (!n) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/school/team-search?number=${encodeURIComponent(n)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(r.status === 404 || r.status === 400 ? t.notFoundTeam : j.error);
      setFound((j.results as TeamSearchResult[]).map((x) => x.team));
    } catch (e) {
      setFound([]);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const list: PickTeam[] = [
    ...found,
    ...followed.filter((x) => !found.some((f) => f.number === x.number && f.program === x.program)),
  ];
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{t.pickOther}</h2>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value.toUpperCase())}
            placeholder={t.findPlaceholder}
            aria-label={t.pickOtherHint}
            autoCapitalize="characters"
            spellCheck={false}
            className="pl-9"
          />
        </div>
        <Button type="submit" size="lg" variant="secondary" disabled={busy || !q.trim()}>
          {busy ? t.loading : t.search}
        </Button>
      </form>
      {error && <p className="text-sm text-muted-foreground">{error}</p>}
      {SCHOOL_PROGRAMS.map(({ program }) => {
        const own = list.filter((x) => x.program === (program as ProgramCode));
        if (!own.length) return null;
        return (
          <div key={program} data-program={program} className="space-y-2 pt-1">
            <ProgramLogo program={program} className="h-6" />
            <div className="grid grid-cols-2 gap-2.5">{own.map(card)}</div>
          </div>
        );
      })}
    </section>
  );
}
