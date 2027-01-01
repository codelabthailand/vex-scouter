"use client";

import { Switch } from "@/components/ui/switch";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText } from "@/lib/i18n/monitor";
import { useFavorites } from "@/lib/favorites";
import { syncPush } from "@/lib/push/client";
import { NotifyToggle } from "./NotifyToggle";

/**
 * Notifications for the followed teams (favorites): on/off for this device
 * + two kinds — score after each match, ~15 min before the next match.
 * Shared by the first-run setup and Settings.
 */
export function NotifySettings() {
  const { t, lang } = useMonitorText();
  const { settings, update } = useMonitorSettings();
  const { items } = useFavorites();
  const teams = items.map((it) => ({ number: it.teamNumber, program: it.program }));

  const setPref = (k: "results" | "next", v: boolean) => {
    const notify = { ...settings.notify, [k]: v };
    update({ notify });
    void syncPush(teams, notify, lang);
  };

  return (
    <div className="space-y-2">
      <NotifyToggle />

      {(
        [
          ["results", t.notifyResults],
          ["next", t.notifyNext],
        ] as const
      ).map(([k, label]) => (
        <label key={k} className="flex cursor-pointer items-center justify-between gap-3 app-card px-3 py-2.5 text-sm">
          <span>{label}</span>
          <Switch checked={settings.notify[k]} onChange={(v) => setPref(k, v)} />
        </label>
      ))}
    </div>
  );
}
