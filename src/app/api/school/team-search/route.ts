import { NextResponse } from "next/server";
import { searchTeam } from "@/lib/team-search";

export const dynamic = "force-dynamic";

/**
 * GET /api/school/team-search?number=2989A → the team in VEX IQ and/or V5
 * (no need to pick a league) + its current-season events, live first.
 */
export async function GET(req: Request) {
  const number = new URL(req.url).searchParams.get("number")?.trim().toUpperCase();
  if (!number || !/^[0-9]{1,6}[A-Z]?$/.test(number)) {
    return NextResponse.json({ error: "invalid team number" }, { status: 400 });
  }
  try {
    const results = await searchTeam(number);
    if (!results.length) return NextResponse.json({ error: `Team ${number} not found` }, { status: 404 });
    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
