import { afterResponse, rest, supabaseConfigured } from "@/lib/supabase-rest";

/*
 * Stored answers that are not about one event (that is lib/event-cache):
 * the current season, CodeLab's roster, a team's season, a team's event list,
 * the CodeLab event list — one row each
 * in public.vexhub_doc_cache (migration codelab-school-supa
 * 20270101_vexhub_doc_cache.sql).
 * A stored answer is returned at once, also when it expired: the rebuild runs
 * after the response. Only a key never stored (or `fresh`, or one that is
 * weeks old) makes the user wait for RobotEvents.
 */

const TABLE = "vexhub_doc_cache";
const LOCK_SEC = 60;
/** `fresh` never rebuilds something younger than this. */
const MIN_FRESH_MS = 30_000;
/** Expired longer than this = too old to show first (new season, app unused). */
const TOO_OLD_MS = 7 * 86400_000;

type Row = { data: unknown; fetched_at: string; expires_at: string };
type Doc<T> = {
  key: string;
  build: () => Promise<T>;
  /** Seconds this answer stays good. */
  ttl: (data: T) => number;
  /** false = a part is missing: shown if there is nothing better, never stored. */
  complete?: (data: T) => boolean;
  fresh?: boolean;
};
/** stale = a newer copy is being fetched right now: ask again in a few seconds. */
export type DocResult<T> = { data: T; stale: boolean };

const iso = (ms: number) => encodeURIComponent(new Date(ms).toISOString());
const inflight = new Map<string, Promise<unknown>>();

/** Build + store (one at a time per key on this server). */
function rebuild<T>(doc: Doc<T>): Promise<T> {
  const running = inflight.get(doc.key) as Promise<T> | undefined;
  if (running) return running;
  const p = (async () => {
    const data = await doc.build();
    if (supabaseConfigured() && (doc.complete?.(data) ?? true)) {
      const now = Date.now();
      await rest(`${TABLE}?on_conflict=key`, {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=minimal",
        body: JSON.stringify({
          key: doc.key,
          data,
          fetched_at: new Date(now).toISOString(),
          expires_at: new Date(now + doc.ttl(data) * 1000).toISOString(),
          refreshing_until: null,
        }),
      }).catch((e) => console.warn(`[doc-cache] write ${doc.key}`, e));
    }
    return data;
  })().finally(() => inflight.delete(doc.key));
  inflight.set(doc.key, p);
  return p;
}

/** Take the lock of a stored row; false = another server is rebuilding it. */
async function claim(key: string): Promise<boolean> {
  const rows = await rest(
    `${TABLE}?key=eq.${encodeURIComponent(key)}&or=(refreshing_until.is.null,refreshing_until.lt.${iso(Date.now())})&select=key`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ refreshing_until: new Date(Date.now() + LOCK_SEC * 1000).toISOString() }),
    },
  );
  return Array.isArray(rows) && rows.length > 0;
}

export async function cachedDoc<T>(doc: Doc<T>): Promise<DocResult<T>> {
  if (!supabaseConfigured()) return { data: await rebuild(doc), stale: false };
  const rows = (await rest(`${TABLE}?key=eq.${encodeURIComponent(doc.key)}&select=data,fetched_at,expires_at`).catch((e) => {
    console.warn(`[doc-cache] read ${doc.key}`, e);
    return null;
  })) as Row[] | null;
  const row = rows?.[0];
  if (!row) return { data: await rebuild(doc), stale: false };

  const old = row.data as T;
  const over = Date.now() - Date.parse(row.expires_at);
  if (over > TOO_OLD_MS || (doc.fresh && Date.now() - Date.parse(row.fetched_at) > MIN_FRESH_MS)) {
    // RobotEvents refused all or part of it: the stored copy is better.
    const data = await rebuild(doc).catch(() => old);
    return { data: (doc.complete?.(data) ?? true) ? data : old, stale: false };
  }
  if (over <= 0) return { data: old, stale: false };
  afterResponse(async () => {
    try {
      if (await claim(doc.key)) await rebuild(doc);
    } catch (e) {
      console.warn(`[doc-cache] refresh ${doc.key}`, e);
    }
  });
  return { data: old, stale: true };
}

/** Keys with this prefix that are stored and still good. */
export async function goodKeys(prefix: string): Promise<Set<string>> {
  const rows = (await rest(`${TABLE}?key=like.${encodeURIComponent(prefix)}*&expires_at=gt.${iso(Date.now())}&select=key`)) as { key: string }[];
  return new Set(rows.map((r) => r.key));
}
