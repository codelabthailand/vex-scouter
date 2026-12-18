"use client";

import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { TeamChip } from "@/components/TeamChip";
import { cn } from "@/lib/utils";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText, type Lang } from "@/lib/i18n/monitor";
import { SCHOOL_PROGRAMS, type SchoolEventsResponse, type SchoolTeam } from "@/lib/school";
import { readLocal } from "@/lib/school-match";
import { ProgramLogo } from "./parts";

/**
 * Monitor settings (per device): teams I coach, text size, theme, language.
 * Every change applies immediately — no save button.
 */
export function SchoolSettingsView() {
  const { t, lang, setLang } = useMonitorText();
  const { settings, update } = useMonitorSettings();
  const [roster, setRoster] = useState<SchoolTeam[]>([]);

  // Our active teams = the teams in our events (cached list, then fresh).
  useEffect(() => {
    const fromEvents = (d: SchoolEventsResponse | null) => {
      const m = new Map<string, SchoolTeam>();
      for (const e of d?.events ?? []) for (const x of e.teams) m.set(`${x.program}:${x.number}`, x);
      return [...m.values()].sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    };
    // Cached list right after mount (not during render: SSR has no storage).
    const raf = requestAnimationFrame(() => {
      const cached = fromEvents(readLocal<SchoolEventsResponse>("vex-scout:school-events"));
      if (cached.length) setRoster(cached);
    });
    fetch("/api/school/events")
      .then((r) => r.json())
      .then((j: SchoolEventsResponse) => setRoster(fromEvents(j)))
      .catch(() => {});
    return () => cancelAnimationFrame(raf);
  }, []);

  const mine = useMemo(() => new Set(settings.myTeams), [settings.myTeams]);
  const toggle = (n: string) =>
    update({ myTeams: mine.has(n) ? settings.myTeams.filter((x) => x !== n) : [...settings.myTeams, n] });

  return (
    <div className="space-y-5">
      <AppHeader back="/school" title={t.settings} />

      <Section title={t.myTeams} hint={t.myTeamsHint}>
        {SCHOOL_PROGRAMS.map((p) => {
          const list = roster.filter((x) => x.program === p.program);
          if (!list.length) return null;
          return (
            <div key={p.program} className="space-y-1.5">
              <ProgramLogo program={p.program} className="h-6" />
              <div className="flex flex-wrap gap-1.5">
                {list.map((x) => {
                  const on = mine.has(x.number);
                  return (
                    <button
                      key={x.id}
                      type="button"
                      onClick={() => toggle(x.number)}
                      aria-pressed={on}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-lg border-2 p-0.5 transition-colors",
                        on ? "border-primary" : "border-transparent opacity-60 hover:opacity-100",
                      )}
                    >
                      <TeamChip team={{ number: x.number, name: x.teamName, country: x.country }} />
                      {on && <Check className="mr-1 h-4 w-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </Section>

      <Section title={t.fontSize}>
        <Segmented
          value={settings.font}
          onChange={(v) => update({ font: v })}
          options={[
            ["normal", t.fontNormal],
            ["small", t.fontSmall],
          ]}
        />
      </Section>

      <Section title={t.theme}>
        <Segmented
          value={settings.theme}
          onChange={(v) => update({ theme: v })}
          options={[
            ["dark", t.themeDark],
            ["light", t.themeLight],
          ]}
        />
      </Section>

      <Section title={t.language}>
        <Segmented<Lang>
          value={lang}
          onChange={setLang}
          options={[
            ["th", "ไทย"],
            ["en", "English"],
          ]}
        />
      </Section>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** iOS-style segmented control. */
function Segmented<V extends string>({
  value,
  onChange,
  options,
}: {
  value: V;
  onChange: (v: V) => void;
  options: [V, string][];
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col rounded-lg border border-border bg-card p-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={cn(
            "rounded-md px-3 py-2 text-sm font-medium",
            value === v ? "bg-primary text-primary-foreground" : "text-muted-foreground",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
