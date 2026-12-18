import { NextResponse } from "next/server";
import { runPushCron } from "@/lib/push/cron";

export const dynamic = "force-dynamic";

/** GET /api/cron/push?secret=CRON_SECRET — call every minute (cron-job.org), same path style as the CodeLab app crons. */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("secret") !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  try {
    return NextResponse.json(await runPushCron());
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
