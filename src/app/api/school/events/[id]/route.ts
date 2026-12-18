import { NextResponse } from "next/server";
import { getSchoolEvent } from "@/lib/school-monitor";

export const dynamic = "force-dynamic";

/** GET /api/school/events/:id[?fresh=1] → our teams at one event, live. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "invalid event id" }, { status: 400 });
  }
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  try {
    return NextResponse.json(await getSchoolEvent(id, fresh));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
