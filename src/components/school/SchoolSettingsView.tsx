"use client";

import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { BookOpen, ChevronRight, Moon, Sun } from "lucide-react";
import { Flag } from "@/components/Flag";
import { cn } from "@/lib/utils";
import { useMonitorSettings } from "@/lib/monitor-settings";
import { useMonitorText, type Lang } from "@/lib/i18n/monitor";
import { TeamPicker } from "./TeamPicker";
import { NotifySettings } from "./NotifySettings";

/**
 * Settings (per device): followed teams (favorites), notifications,
 * text size, theme, language.
 * Every change applies immediately — no save button.
 */
export function SchoolSettingsView() {
  const { t, lang, setLang } = useMonitorText();
  const { settings, update } = useMonitorSettings();
  return (
    <div className="space-y-5">
      <AppHeader back="/monitor" title={t.settings} />

      <Section title={t.welcomeTeams} hint={t.welcomeTeamsHint}>
        <TeamPicker />
      </Section>

      <Section title={t.notifications}>
        <NotifySettings />
      </Section>

      <Section title={t.fontSize}>
        <Segmented
          value={settings.font}
          onChange={(v) => update({ font: v })}
          options={[
            ["normal", <span key="n" className="text-lg font-semibold" aria-label={t.fontNormal}>Aa</span>],
            ["small", <span key="s" className="text-xs font-semibold" aria-label={t.fontSmall}>Aa</span>],
          ]}
        />
      </Section>

      <Section title={t.theme}>
        <Segmented
          value={settings.theme}
          onChange={(v) => update({ theme: v })}
          options={[
            ["dark", <Moon key="d" className="mx-auto h-5 w-5" aria-label={t.themeDark} />],
            ["light", <Sun key="l" className="mx-auto h-5 w-5" aria-label={t.themeLight} />],
          ]}
        />
      </Section>

      <Section title={t.language}>
        <Segmented<Lang>
          value={lang}
          onChange={setLang}
          options={[
            ["th", <Flag key="th" country="Thailand" className="mx-auto h-5 w-7" />],
            ["en", <Flag key="en" country="United Kingdom" className="mx-auto h-5 w-7" />],
          ]}
        />
      </Section>

      <Link
        href="/guide"
        className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-3 text-sm font-semibold"
      >
        <BookOpen className="h-4 w-4 text-primary" />
        <span className="flex-1">{t.guideLink}</span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </Link>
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
  options: [V, React.ReactNode][];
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
