"use client";

import { useEffect, useState, useCallback } from "react";
import { readTeamLink } from "@/lib/team-link";

export type WatchedTeam = {
  teamId: number | null;
  teamNumber: string;
  teamName: string | null;
  program: string;
  addedAt: number;
};

const STORAGE_KEY = "vex-scout:watchlist";

function read(): WatchedTeam[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is WatchedTeam =>
        e &&
        typeof e === "object" &&
        typeof e.teamNumber === "string" &&
        typeof e.program === "string",
    );
  } catch {
    return [];
  }
}

function write(items: WatchedTeam[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    // Notify other instances of the hook in the same tab.
    window.dispatchEvent(new CustomEvent("vex-scout:watchlist-changed"));
  } catch {
    // ignore quota / privacy errors
  }
}

function makeKey(teamNumber: string, program: string): string {
  return `${program.toUpperCase()}::${teamNumber.toUpperCase()}`;
}

function merge(cur: WatchedTeam[], teams: WatchInput[]): WatchedTeam[] {
  const next = [...cur];
  for (const t of teams) {
    const k = makeKey(t.teamNumber, t.program);
    if (next.some((e) => makeKey(e.teamNumber, e.program) === k)) continue;
    next.push({
      teamId: t.teamId ?? null,
      teamNumber: t.teamNumber.toUpperCase(),
      teamName: t.teamName ?? null,
      program: t.program.toUpperCase(),
      addedAt: Date.now(),
    });
  }
  return next;
}

/** Names for teams that came in by number only (team links). */
export function fillTeamNames(known: WatchInput[]): void {
  const byKey = new Map(known.map((t) => [makeKey(t.teamNumber, t.program), t]));
  const cur = read();
  let changed = false;
  const next = cur.map((e) => {
    const k = e.teamName ? undefined : byKey.get(makeKey(e.teamNumber, e.program));
    if (!k?.teamName) return e;
    changed = true;
    return { ...e, teamName: k.teamName, teamId: e.teamId ?? k.teamId };
  });
  if (changed) write(next);
}

// Teams carried by the address go in as this file loads: before the first
// screen reads the list, so the first-run picker never flashes.
if (typeof window !== "undefined") {
  const { teams, startOnly } = readTeamLink(new URLSearchParams(window.location.search));
  const cur = read();
  if (teams.length && !(startOnly && cur.length)) {
    const next = merge(cur, teams.map((t) => ({ ...t, teamId: null })));
    if (next.length !== cur.length) write(next);
  }
}

// Subscribe a component to the current watchlist. Updates when this tab or
// another tab mutates localStorage.
export type WatchInput = {
  teamId: number | null;
  teamNumber: string;
  teamName?: string | null;
  program: string;
};

export function useWatchlist(): {
  items: WatchedTeam[];
  has: (teamNumber: string, program: string) => boolean;
  toggle: (team: WatchInput) => void;
  remove: (teamNumber: string, program: string) => void;
  addMany: (teams: WatchInput[]) => void;
  removeMany: (teams: { teamNumber: string; program: string }[]) => void;
} {
  const [items, setItems] = useState<WatchedTeam[]>(() => read());

  useEffect(() => {
    const onChange = () => setItems(read());
    window.addEventListener("storage", onChange);
    window.addEventListener("vex-scout:watchlist-changed", onChange);
    return () => {
      window.removeEventListener("storage", onChange);
      window.removeEventListener("vex-scout:watchlist-changed", onChange);
    };
  }, []);

  const has = useCallback(
    (teamNumber: string, program: string) => {
      const k = makeKey(teamNumber, program);
      return items.some((e) => makeKey(e.teamNumber, e.program) === k);
    },
    [items],
  );

  const toggle = useCallback((team: WatchInput) => {
    const k = makeKey(team.teamNumber, team.program);
    const cur = read();
    const exists = cur.some((e) => makeKey(e.teamNumber, e.program) === k);
    const next = exists
      ? cur.filter((e) => makeKey(e.teamNumber, e.program) !== k)
      : [
          ...cur,
          {
            teamId: team.teamId,
            teamNumber: team.teamNumber.toUpperCase(),
            teamName: team.teamName ?? null,
            program: team.program.toUpperCase(),
            addedAt: Date.now(),
          },
        ];
    write(next);
    setItems(next);
  }, []);

  const remove = useCallback((teamNumber: string, program: string) => {
    const k = makeKey(teamNumber, program);
    const next = read().filter((e) => makeKey(e.teamNumber, e.program) !== k);
    write(next);
    setItems(next);
  }, []);

  const addMany = useCallback((teams: WatchInput[]) => {
    const next = merge(read(), teams);
    write(next);
    setItems(next);
  }, []);

  const removeMany = useCallback((teams: { teamNumber: string; program: string }[]) => {
    const gone = new Set(teams.map((t) => makeKey(t.teamNumber, t.program)));
    const next = read().filter((e) => !gone.has(makeKey(e.teamNumber, e.program)));
    write(next);
    setItems(next);
  }, []);

  return { items, has, toggle, remove, addMany, removeMany };
}
