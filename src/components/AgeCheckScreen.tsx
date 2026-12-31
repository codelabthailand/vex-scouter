"use client";

import { AppHeader } from "@/components/AppHeader";
import { AgeCheckView } from "@/components/AgeCheckView";
import { useMonitorText } from "@/lib/i18n/monitor";

/** Age check with the app's own header (Thai / English title). */
export function AgeCheckScreen() {
  const { t } = useMonitorText();
  return (
    <>
      <AppHeader title={t.navAge} back="/" />
      <p className="mb-4 text-base text-muted-foreground">{t.navAgeHint}</p>
      <AgeCheckView />
    </>
  );
}
