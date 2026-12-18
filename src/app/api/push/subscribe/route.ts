import { NextResponse } from "next/server";
import { z } from "zod";
import { deleteSubscription, upsertSubscription } from "@/lib/push/store";

const Body = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({ p256dh: z.string(), auth: z.string() }),
  }),
  teams: z.array(z.object({ number: z.string().max(10), program: z.string().max(8) })).max(60),
  prefs: z.object({ results: z.boolean(), next: z.boolean() }),
  lang: z.string().max(5).optional(),
});

/** POST = save/refresh this device's subscription + followed teams + prefs. */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  const { subscription, teams, prefs, lang } = parsed.data;
  try {
    await upsertSubscription({
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      teams: teams.map((t) => ({ number: t.number.toUpperCase(), program: t.program.toUpperCase() })),
      notify_results: prefs.results,
      notify_next: prefs.next,
      lang: lang ?? "th",
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}

/** DELETE = this device turned notifications off. */
export async function DELETE(req: Request) {
  const body = (await req.json().catch(() => null)) as { endpoint?: string } | null;
  if (!body?.endpoint) return NextResponse.json({ error: "missing endpoint" }, { status: 400 });
  try {
    await deleteSubscription(body.endpoint);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
