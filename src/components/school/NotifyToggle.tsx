"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText } from "@/lib/i18n/monitor";
import { useFavorites } from "@/lib/favorites";
import { disablePush, enablePush, getPushState, testPush, type PushState } from "@/lib/push/client";

/**
 * The one on/off for notifications on this device: a row with a switch, on the
 * home screen (`home`) and in Settings. Home leaves it out when the device
 * can't do it, and lets iPhone users put the install hint away for good.
 */
export function NotifyToggle({ home = false }: { home?: boolean }) {
  const { t, lang } = useMonitorText();
  const { settings, ready, update } = useMonitorSettings();
  const { items } = useFavorites();
  const [state, setState] = useState<PushState | null>(null);
  /** Where the switch is heading while the browser asks / the server saves. */
  const [target, setTarget] = useState<boolean | null>(null);
  const [tried, setTried] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void getPushState().then(setState);
  }, []);

  if (!ready || !state) return null;
  const canSwitch = state === "on" || state === "off";
  if (home && !canSwitch && !tried && (state !== "ios-needs-install" || settings.notifyLater)) return null;

  const flip = async (on: boolean) => {
    setTarget(on);
    setTried(true);
    setFailed(false);
    try {
      if (on) {
        const teams = items.map((it) => ({ number: it.teamNumber, program: it.program }));
        setState(await enablePush(teams, settings.notify, lang));
      } else {
        await disablePush();
        setState("off");
      }
    } catch {
      setFailed(true);
      setState(await getPushState());
    } finally {
      setTarget(null);
    }
  };

  const text = failed
    ? t.notifyFailed
    : state === "ios-needs-install"
      ? t.notifyIosInstall
      : state === "denied"
        ? t.notifyDenied
        : state === "unsupported"
          ? t.notifyUnsupported
          : t.notifyInviteText;

  return (
    <section className="app-card px-4 py-3.5">
      <div className="flex items-center gap-3">
        <Bell className="h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">{t.notifyInviteTitle}</h2>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
        {canSwitch && (
          <Switch
            size="lg"
            checked={target ?? state === "on"}
            onChange={(v) => void flip(v)}
            disabled={target !== null || !items.length}
            label={t.notifyInviteTitle}
          />
        )}
      </div>
      {home && state === "ios-needs-install" && (
        <button type="button" onClick={() => update({ notifyLater: true })} className="ml-9 min-h-11 text-sm font-semibold text-muted-foreground">
          {t.later}
        </button>
      )}
      {!home && state === "on" && (
        <button type="button" onClick={() => void testPush()} className="-mb-2 ml-9 min-h-11 text-sm font-semibold text-primary">
          {t.notifyTest}
        </button>
      )}
    </section>
  );
}
