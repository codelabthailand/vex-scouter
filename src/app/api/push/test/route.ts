import { NextResponse } from "next/server";
import { listSubscriptions } from "@/lib/push/store";
import { sendPush } from "@/lib/push/send";

/** POST {endpoint} → a test notification to that device. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  const sub = (await listSubscriptions()).find((s) => s.endpoint === body?.endpoint);
  if (!sub) return NextResponse.json({ error: "not subscribed" }, { status: 404 });
  const ok = await sendPush(sub, { title: "VEX Hub", body: sub.lang === "en" ? "Notifications are working ✅" : "การแจ้งเตือนใช้งานได้แล้ว ✅", url: "/monitor", tag: "test" });
  return NextResponse.json({ ok });
}
