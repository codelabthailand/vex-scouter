"use client";

import { useEffect, useRef } from "react";
import { useFavorites } from "@/lib/favorites";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText } from "@/lib/i18n/monitor";
import { registerSW, syncPush } from "@/lib/push/client";
import { usePathname } from "next/navigation";
import { fillTeamNames } from "@/lib/watchlist";
import { loadCodelabTeams } from "@/lib/codelab-teams";
import { manifestHref, teamLinkQuery, withoutTeamLink } from "@/lib/team-link";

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
    // The teams in the address are in the list now (lib/watchlist) → clean address.
    const clean = withoutTeamLink(new URL(window.location.href));
    if (clean !== window.location.pathname + window.location.search + window.location.hash)
      window.history.replaceState(window.history.state, "", clean);
  }, []);

  // "Add to home screen" takes the followed teams along (lib/team-link).
  const pathname = usePathname();
  useEffect(() => {
    if (!mounted) return;
    document.querySelector('link[rel="manifest"]')?.setAttribute("href", manifestHref(teamLinkQuery(items)));
  }, [items, mounted, pathname]);

  // Teams from a link have no name yet.
  const nameless = items.some((it) => !it.teamName);
  useEffect(() => {
    if (!nameless) return;
    loadCodelabTeams()
      .then((teams) => fillTeamNames(teams.map((x) => ({ teamId: x.id, teamNumber: x.number, teamName: x.teamName, program: x.program }))))
      .catch(() => {});
  }, [nameless]);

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
