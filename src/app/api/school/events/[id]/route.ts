import { NextResponse } from "next/server";
import { getSchoolEvent } from "@/lib/school-monitor";

export const dynamic = "force-dynamic";

/** GET /api/school/events/:id[?fresh=1][&track=NUM,…] → followed teams at one event, live. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isFinite(id)) {
    return NextResponse.json({ error: "invalid event id" }, { status: 400 });
  }
  const sp = new URL(req.url).searchParams;
  const fresh = sp.get("fresh") === "1";
  // ?track=2989A,1234B → follow those teams instead of our school's.
  const track = (sp.get("track") ?? "").split(",").filter(Boolean);
  try {
    return NextResponse.json(await getSchoolEvent(id, fresh, track));
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
