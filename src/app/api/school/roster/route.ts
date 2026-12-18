import { NextResponse } from "next/server";
import { loadRoster } from "@/lib/school-monitor";

/** GET /api/school/roster → CodeLab's teams registered this season ("add all CodeLab"). */
export async function GET() {
  try {
    const teams = (await loadRoster()).filter((t) => t.registered);
    return NextResponse.json({ teams });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
