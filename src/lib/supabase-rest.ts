import { after } from "next/server";

/*
 * The one PostgREST client for the CodeLab Supabase (tables vexhub_*,
 * service role only). Plain fetch: no supabase-js dependency in vex-scout.
 */

/** Run after the response was sent (right away when there is no request: scripts). */
export function afterResponse(work: () => Promise<void>): void {
  try {
    after(work);
  } catch {
    void work();
  }
}

export function supabaseConfigured(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY);
}

function env() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_KEY not set");
  return { url: `${url}/rest/v1`, key };
}

export async function rest(path: string, init: RequestInit & { prefer?: string } = {}) {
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
