"use client";

import { useEffect, useState } from "react";
import { readLocal, writeLocal } from "@/lib/school-match";

/*
 * Show what this device already has, then update it: the answer of `url` is
 * kept under `key` on the device (also after closing the app), painted at
 * once the next time and refreshed behind it. The newest MAX_KEPT are kept.
 */

const STORE = "vex-scout:team-data";
const MAX_KEPT = 30;
/** Asked for less than this ago: no new request. */
const JUST_NOW = 15_000;
const RETRY_MS = 20_000;

type Entry = { at: number; data: unknown };
/** Answers may say: partial = a part is missing (not kept), stale = a newer copy is on its way. */
type Flags = { partial?: boolean; stale?: boolean; error?: string };
/** error "" = could not be reached now, it keeps trying; text = the server said why (no such team). */
export type Stored<T> = { data: T } | { error: string };

const readAll = () => readLocal<Record<string, Entry>>(STORE) ?? {};
const forced = new Set<string>();

function keep(key: string, data: unknown) {
  const newest = Object.entries({ ...readAll(), [key]: { at: Date.now(), data } })
    .sort((a, b) => b[1].at - a[1].at)
    .slice(0, MAX_KEPT);
  writeLocal(STORE, Object.fromEntries(newest));
}

/** Pull to refresh: the next read of this key asks for a fresh copy (the old one stays on screen). */
export const forceRefetch = (key: string) => void forced.add(key);

export function useStoredFetch<T extends object>(
  /** null = nothing to load now. */
  key: string | null,
  url: string,
  /** Ask again every … ms (e.g. a live event); null = no. */
  pollMs?: (data: T) => number | null,
): Stored<T> | undefined {
  const [shown, setShown] = useState<Record<string, Stored<T>>>({});

  useEffect(() => {
    if (!key) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const put = (v: Stored<T>) => !gone && setShown((m) => ({ ...m, [key]: v }));
    const again = (ms: number | null | undefined, retry = false) => {
      if (gone || !ms) return;
      timer = setTimeout(() => (document.hidden ? again(ms, retry) : void load(retry)), ms);
    };

    const load = async (retry = false) => {
      const fresh = forced.delete(key);
      const old = readAll()[key]?.data as T | undefined;
      try {
        const r = await fetch(fresh ? `${url}&fresh=1` : url);
        const j = (await r.json()) as T & Flags;
        if (r.status === 404) return put({ error: j.error ?? "Not found" });
        if (!r.ok) throw new Error(j.error);
        if (!j.partial) keep(key, j);
        put({ data: j.partial && old ? old : j });
        // The server is fetching a newer copy: pick it up once.
        again(j.stale && !retry ? 6000 : pollMs?.(j), !!j.stale);
      } catch {
        // The stored copy stays on screen; nothing stored → say so and try again.
        if (!old) put({ error: "" });
        again(RETRY_MS);
      }
    };

    const raf = requestAnimationFrame(() => {
      const hit = readAll()[key];
      if (hit) put({ data: hit.data as T });
      if (!hit || forced.has(key) || Date.now() - hit.at > JUST_NOW) void load();
      else again(pollMs?.(hit.data as T));
    });
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
    // pollMs is a constant function of the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, url]);

  return key ? shown[key] : undefined;
}
