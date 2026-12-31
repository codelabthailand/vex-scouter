"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText } from "@/lib/i18n/monitor";
import { useFavorites } from "@/lib/favorites";
import { enablePush, getPushState, type PushState } from "@/lib/push/client";

/** Asked on the home screen, after people have seen their team. "Not now" hides it for good (Settings has it). */
export function NotifyInvite() {
  const { t, lang } = useMonitorText();
  const { settings, ready, update } = useMonitorSettings();
  const { items } = useFavorites();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getPushState().then(setState);
  }, []);

  if (!ready || settings.notifyLater || (state !== "off" && state !== "ios-needs-install")) return null;

  const turnOn = async () => {
    setBusy(true);
    try {
      const teams = items.map((it) => ({ number: it.teamNumber, program: it.program }));
      setState(await enablePush(teams, settings.notify, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="app-card space-y-3 px-4 py-3.5">
      <div className="flex gap-3">
        <Bell className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{t.notifyInviteTitle}</h2>
          <p className="text-sm text-muted-foreground">{state === "off" ? t.notifyInviteText : t.notifyIosInstall}</p>
        </div>
      </div>
      <div className="flex gap-2">
        {state === "off" && (
          <Button size="lg" onClick={() => void turnOn()} disabled={busy} className="flex-1">
            {t.notifyEnable}
          </Button>
        )}
        <Button size="lg" variant="secondary" onClick={() => update({ notifyLater: true })} className="flex-1">
          {t.later}
        </Button>
      </div>
    </section>
  );
}
