"use client";

import { useEffect, useRef } from "react";
import { useFavorites } from "@/lib/favorites";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText } from "@/lib/i18n/monitor";
import { registerSW, syncPush } from "@/lib/push/client";

/**
 * Mounted once (root layout): registers the service worker (PWA + push) and
 * keeps the server's copy of this device's followed teams in sync whenever
 * favorites change — so notifications always follow the favorites list.
 */
export function AppBoot() {
  const { items, mounted } = useFavorites();
  const { settings } = useMonitorSettings();
  const { lang } = useMonitorText();
  const last = useRef("");

  useEffect(() => {
    void registerSW();
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const teams = items.map((it) => ({ number: it.teamNumber, program: it.program }));
    const sig = JSON.stringify([teams, settings.notify, lang]);
    if (sig === last.current) return;
    last.current = sig;
    void syncPush(teams, settings.notify, lang);
  }, [items, mounted, settings.notify, lang]);

  return null;
}
