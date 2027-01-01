"use client";

import Link from "next/link";
import { ChevronRight, Trophy } from "lucide-react";
import { useMonitorText } from "@/lib/i18n/monitor";

/** Way in to the results page (home, a team's season). `team` opens it on that team. */
export function ResultsLink({ team }: { team?: string }) {
  const { t } = useMonitorText();
  return (
    <Link href={team ? `/results?team=${encodeURIComponent(team)}` : "/results"} className="app-card flex items-center gap-3 px-4 py-3.5">
      <Trophy className="h-6 w-6 shrink-0 text-tier-gold" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">{t.navResults}</span>
        <span className="block text-sm text-muted-foreground">{t.navResultsHint}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
    </Link>
  );
}
