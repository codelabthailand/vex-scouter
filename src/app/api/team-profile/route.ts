import { NextResponse } from "next/server";
import { TeamNotFound, loadTeamSeason } from "@/lib/team-season";

export const dynamic = "force-dynamic";

/** GET /api/team-profile?team=&program=[&season=][&fresh=1] → one team's season. `stale` = newer copy on its way. */
export async function GET(req: Request) {
  const qs = new URL(req.url).searchParams;
  const team = qs.get("team")?.trim().toUpperCase();
  if (!team || !/^[0-9]{1,6}[A-Z]{0,2}$/.test(team)) return NextResponse.json({ error: "missing team" }, { status: 400 });
  try {
    const { data, stale } = await loadTeamSeason(team, (qs.get("program") ?? "V5RC").toUpperCase(), {
      seasonId: Number(qs.get("season")) || undefined,
      fresh: qs.get("fresh") === "1",
    });
    return NextResponse.json({ ...data, stale });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: err instanceof TeamNotFound ? 404 : 502 });
  }
}
