
/*
 * Push subscriptions in the CodeLab Supabase (tables vexhub_*, service role
 * only — migration codelab-school-supa/supabase/migrations/20261218_vexhub_push.sql).
 * Client: lib/supabase-rest.ts.
 */

import { rest } from "@/lib/supabase-rest";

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
/** First caller wins; match_id holds the award id for kind "award". */
export async function claimSend(endpoint: string, matchId: number, kind: "result" | "next" | "award"): Promise<boolean> {
  const rows = (await rest("vexhub_push_sent?on_conflict=endpoint,match_id,kind", {
    method: "POST",
    prefer: "resolution=ignore-duplicates,return=representation",
    body: JSON.stringify({ endpoint, match_id: matchId, kind }),
  })) as unknown[];
  return (rows ?? []).length > 0;
}
