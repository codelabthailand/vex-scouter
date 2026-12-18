"use client";

import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText } from "@/lib/i18n/monitor";
import { useFavorites } from "@/lib/favorites";
import { TeamPicker } from "./TeamPicker";
import { NotifySettings } from "./NotifySettings";

/**
 * First-run setup (Monitor sends you here until done): pick the teams to
 * follow (favorites, several allowed) and turn on notifications.
 * Same blocks live in Settings for later changes.
 */
export function WelcomeView() {
  const { t } = useMonitorText();
  const { update } = useMonitorSettings();
  const { items } = useFavorites();
  const router = useRouter();

  const finish = () => {
    update({ onboarded: true });
    router.replace("/monitor");
  };

  return (
    <div className="space-y-5">
      <AppHeader title={t.welcomeTitle} />
      <p className="text-sm text-muted-foreground">{t.welcomeIntro}</p>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t.welcomeTeams}</h2>
        <p className="text-xs text-muted-foreground">{t.welcomeTeamsHint}</p>
        <TeamPicker />
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">{t.notifications}</h2>
        <NotifySettings />
      </section>

      <button
        type="button"
        onClick={finish}
        disabled={!items.length}
        className="w-full rounded-lg bg-primary px-4 py-3 text-base font-semibold text-primary-foreground disabled:opacity-50"
      >
        {t.done}
      </button>
    </div>
  );
}
