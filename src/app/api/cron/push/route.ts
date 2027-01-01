import { NextResponse, after } from "next/server";
import { runPushCron } from "@/lib/push/cron";
import { warmCache } from "@/lib/warm-cache";

export const dynamic = "force-dynamic";

/** GET /api/cron/push?secret=CRON_SECRET — call every minute (cron-job.org), same path style as the CodeLab app crons. */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("secret") !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  // Pushes first; then store one more CodeLab team / event (lib/warm-cache).
  after(() => warmCache().catch((e) => console.warn("[warm-cache]", e)));
  try {
    return NextResponse.json(await runPushCron());
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
