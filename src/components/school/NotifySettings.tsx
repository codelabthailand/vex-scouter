"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText } from "@/lib/i18n/monitor";
import { useFavorites } from "@/lib/favorites";
import { disablePush, enablePush, getPushState, syncPush, testPush, type PushState } from "@/lib/push/client";

/**
 * Notifications for the followed teams (favorites): on/off for this device
 * + two kinds — score after each match, ~15 min before the next match.
 * Shared by the first-run setup and Settings.
 */
export function NotifySettings() {
  const { t, lang } = useMonitorText();
  const { settings, update } = useMonitorSettings();
  const { items } = useFavorites();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getPushState().then(setState);
  }, []);

  const teams = items.map((it) => ({ number: it.teamNumber, program: it.program }));

  const turnOn = async () => {
    setBusy(true);
    try {
      setState(await enablePush(teams, settings.notify, lang));
    } finally {
      setBusy(false);
    }
  };
  const turnOff = async () => {
    setBusy(true);
    try {
      await disablePush();
      setState("off");
    } finally {
      setBusy(false);
    }
  };
  const setPref = (k: "results" | "next", v: boolean) => {
    const notify = { ...settings.notify, [k]: v };
    update({ notify });
    void syncPush(teams, notify, lang);
  };

  return (
    <div className="space-y-2">
      {state === "on" ? (
        <div className="flex items-center gap-2">
          <span className="inline-flex flex-1 items-center gap-2 text-sm font-semibold text-primary">
            <Bell className="h-4 w-4" /> {t.notifyOn}
          </span>
          <button type="button" onClick={() => void testPush()} className="text-sm text-muted-foreground hover:text-foreground">
            {t.notifyTest}
          </button>
          <button type="button" onClick={() => void turnOff()} disabled={busy} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <BellOff className="h-4 w-4" /> {t.notifyOff}
          </button>
        </div>
      ) : state === "off" ? (
        <button
          type="button"
          onClick={() => void turnOn()}
          disabled={busy || !items.length}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          <Bell className="h-4 w-4" /> {t.notifyEnable}
        </button>
      ) : state ? (
        <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          {state === "ios-needs-install" ? t.notifyIosInstall : state === "denied" ? t.notifyDenied : t.notifyUnsupported}
        </p>
      ) : null}

      {(
        [
          ["results", t.notifyResults],
          ["next", t.notifyNext],
        ] as const
      ).map(([k, label]) => (
        <label key={k} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-sm">
          <span>{label}</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.notify[k]}
            onClick={() => setPref(k, !settings.notify[k])}
            className={cn(
              "relative h-6 w-11 shrink-0 rounded-full transition-colors",
              settings.notify[k] ? "bg-primary" : "bg-muted",
            )}
          >
            <span
              className={cn(
                "absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform",
                settings.notify[k] ? "translate-x-5" : "translate-x-0.5",
              )}
            />
          </button>
        </label>
      ))}
    </div>
  );
}
