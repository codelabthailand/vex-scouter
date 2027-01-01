import { goodKeys } from "@/lib/doc-cache";
import { loadEventData } from "@/lib/event-cache";
import { findProgram } from "@/lib/robotevents/programs";
import { findCurrentSeason } from "@/lib/robotevents/season";
import { getSchoolEvents, loadRoster } from "@/lib/school-monitor";
import { rest, supabaseConfigured } from "@/lib/supabase-rest";
import { searchTeam, searchKey } from "@/lib/team-search";
import { loadTeamSeason, seasonKey } from "@/lib/team-season";

/**
 * Keeps CodeLab's own teams and events stored before anybody opens them.
 * Runs after the every-minute cron; one small piece of work per tick
 * (≈5 RobotEvents calls), so it never competes with a live event.
 */
export async function warmCache(): Promise<string | null> {
  if (!supabaseConfigured()) return null;
  const teams = (await loadRoster()).filter((t) => t.registered);

  const todo: { key: string; run: () => Promise<unknown> }[] = [];
  const [seasons, searches] = await Promise.all([goodKeys("season:"), goodKeys("search:")]);
  for (const t of teams) {
    const season = await findCurrentSeason(findProgram(t.program)!.id);
    const key = seasonKey(t.number, t.program, season.id);
    if (!seasons.has(key)) todo.push({ key, run: () => loadTeamSeason(t.number, t.program, { fresh: true }) });
    if (!searches.has(searchKey(t.number))) todo.push({ key: searchKey(t.number), run: () => searchTeam(t.number) });
  }
  const { events } = await getSchoolEvents();
  const rows = (await rest("vexhub_event_cache?part=eq.matches&select=event_id")) as { event_id: number }[];
  const stored = new Set(rows.map((r) => r.event_id));
  for (const { event } of events)
    if (!stored.has(event.id)) todo.push({ key: `event:${event.id}`, run: () => loadEventData(event.id) });

  // Any of them, not the first: one that keeps failing must not block the rest.
  const next = todo[Math.floor(Math.random() * todo.length)];
  if (!next) return null;
  await next.run();
  return next.key;
}
