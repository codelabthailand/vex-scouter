
/*
 * Push subscriptions in the CodeLab Supabase (tables vexhub_*, service role
 * only — migration codelab-school-supa/supabase/migrations/20261218_vexhub_push.sql).
 * Plain PostgREST over fetch: no supabase-js dependency in vex-scout.
 */

export type PushTeam = { number: string; program: string };
export type PushSubRow = {
  endpoint: string;
  p256dh: string;
  auth: string;
  teams: PushTeam[];
  notify_results: boolean;
  notify_next: boolean;
  lang: string;
};

function env() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_KEY not set");
  return { url: `${url}/rest/v1`, key };
}

async function rest(path: string, init: RequestInit & { prefer?: string } = {}) {
  const { url, key } = env();
  const res = await fetch(`${url}/${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.prefer ? { Prefer: init.prefer } : {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 200)}`);
  // return=minimal answers 201/204 with an empty body.
  return text ? JSON.parse(text) : null;
}

export async function upsertSubscription(row: PushSubRow) {
  await rest("vexhub_push_subscriptions?on_conflict=endpoint", {
    method: "POST",
    prefer: "resolution=merge-duplicates,return=minimal",
    body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }),
  });
}

export async function deleteSubscription(endpoint: string) {
  await rest(`vexhub_push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}`, {
    method: "DELETE",
    prefer: "return=minimal",
  });
}

export async function listSubscriptions(): Promise<PushSubRow[]> {
  return (await rest("vexhub_push_subscriptions?select=*")) as PushSubRow[];
}

/** Claim (endpoint, match, kind) once. true = first time → send it. */
export async function claimSend(endpoint: string, matchId: number, kind: "result" | "next"): Promise<boolean> {
  const rows = (await rest("vexhub_push_sent?on_conflict=endpoint,match_id,kind", {
    method: "POST",
    prefer: "resolution=ignore-duplicates,return=representation",
    body: JSON.stringify({ endpoint, match_id: matchId, kind }),
  })) as unknown[];
  return (rows ?? []).length > 0;
}
