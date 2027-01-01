import { cachedDoc } from "@/lib/doc-cache";
import { reGetAllPaged } from "./client";
import { SeasonSchema } from "./schemas";

export const V5RC_PROGRAM_ID = 1;

type Season = { id: number; name: string };
const HOUR = 3600_000;
const known = new Map<number, { at: number; season: Season }>();

/**
 * The season we are in. Nearly every screen asks for it BEFORE reading its own
 * stored data, so it is stored too (memory 1 h → Supabase 1 day): a RobotEvents
 * rate limit here used to hang screens whose data we already had.
 */
export async function findCurrentSeason(programId: number): Promise<Season> {
  const hit = known.get(programId);
  if (hit && Date.now() - hit.at < HOUR) return hit.season;
  const { data } = await cachedDoc({
    key: `current-season:${programId}`,
    ttl: () => 86400,
    build: () => askCurrentSeason(programId),
  });
  known.set(programId, { at: Date.now(), season: data });
  return data;
}

// Pick the most relevant season for scouting right now:
//   1. If a season is currently active (today within start..end), use it.
//   2. Otherwise, prefer the most recent season that has already *started*
//      (start <= today). This keeps us on the just-finished season during
//      off-season months instead of jumping to a future season with no data.
//   3. Only if every known season is still in the future, fall back to the
//      earliest upcoming one.
async function askCurrentSeason(programId: number): Promise<Season> {
  const seasons = await reGetAllPaged(
    "/seasons",
    { "program[]": programId },
    SeasonSchema,
    { revalidate: 60 * 60 * 24, tags: ["seasons", `seasons:${programId}`] },
    3,
  );

  if (!seasons.length) {
    throw new Error(`No seasons returned for program ${programId}`);
  }

  const now = Date.now();

  const active = seasons.find((s) => {
    const start = s.start ? new Date(s.start).getTime() : 0;
    const end = s.end ? new Date(s.end).getTime() : Infinity;
    return now >= start && now <= end;
  });
  if (active) return { id: active.id, name: active.name };

  const started = seasons
    .filter((s) => {
      const start = s.start ? new Date(s.start).getTime() : 0;
      return start <= now;
    })
    .sort((a, b) => {
      const aStart = a.start ? new Date(a.start).getTime() : 0;
      const bStart = b.start ? new Date(b.start).getTime() : 0;
      return bStart - aStart;
    });
  if (started.length) return { id: started[0].id, name: started[0].name };

  const upcoming = [...seasons].sort((a, b) => {
    const aStart = a.start ? new Date(a.start).getTime() : 0;
    const bStart = b.start ? new Date(b.start).getTime() : 0;
    return aStart - bStart;
  });
  return { id: upcoming[0].id, name: upcoming[0].name };
}

export async function findCurrentV5RCSeason() {
  return findCurrentSeason(V5RC_PROGRAM_ID);
}
