import { NextResponse } from "next/server";
import { getSchoolEvents } from "@/lib/school-monitor";

export const dynamic = "force-dynamic";

/** GET /api/school/events[?fresh=1] → events our teams are entered in. */
export async function GET(req: Request) {
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  try {
    return NextResponse.json(await getSchoolEvents(fresh));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
