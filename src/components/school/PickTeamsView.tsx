"use client";

import { useRouter } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText } from "@/lib/i18n/monitor";
import { useFavorites } from "@/lib/favorites";
import { TeamPicker } from "./TeamPicker";

/** First screen without teams, and "edit teams" later: tap cards, one button to go. */
export function PickTeamsView() {
  const { t } = useMonitorText();
  const { settings, update } = useMonitorSettings();
  const { items } = useFavorites();
  const router = useRouter();

  const go = () => {
    update({ onboarded: true });
    router.push("/");
  };

  return (
    <div>
      <AppHeader title={t.pickTitle} back={settings.onboarded && items.length ? "/" : undefined} />
      <TeamPicker />
      <div className="app-foot mt-5">
        <Button size="lg" onClick={go} disabled={!items.length} className="h-12 w-full rounded-full font-semibold">
          {!items.length ? t.pickFirst : items.length === 1 ? t.seeTeam(items[0].teamNumber) : t.seeTeams(items.length)}
        </Button>
      </div>
    </div>
  );
}
