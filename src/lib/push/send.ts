import webpush from "web-push";
import { deleteSubscription, type PushSubRow } from "./store";

let ready = false;
function init() {
  if (ready) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subject) throw new Error("VAPID keys not set");
  webpush.setVapidDetails(subject, pub, priv);
  ready = true;
}

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

/** Send one notification; a gone subscription (404/410) is deleted. */
export async function sendPush(sub: PushSubRow, payload: PushPayload): Promise<boolean> {
  init();
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 60 * 30 },
    );
    return true;
  } catch (err) {
    const code = (err as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await deleteSubscription(sub.endpoint).catch(() => {});
    return false;
  }
}
