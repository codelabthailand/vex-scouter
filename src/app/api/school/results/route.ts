import { NextResponse } from "next/server";
import { getSchoolResults } from "@/lib/school-monitor";

export const dynamic = "force-dynamic";

/** GET /api/school/results → events CodeLab teams played this season + the awards they won. */
export async function GET() {
  try {
    return NextResponse.json(await getSchoolResults());
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
