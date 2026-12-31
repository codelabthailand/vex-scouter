"use client";

import { useCallback, useEffect, useState } from "react";

/*
 * Coach-monitor settings — per device (localStorage), one object, applied to
 * <html> by applySettings() and by the no-flash script in the root layout.
 *   theme  dark | light            → html.dark
 *   font   normal | small          → html[data-font="small"] (one step down)
 *   onboarded  first-run setup done (else the app opens the team picker, /teams)
 *   notify     which alerts this device wants (results / next match)
 * Followed teams = the favorites list (lib/favorites), not stored here.
 * Language lives in lib/i18n/monitor.ts (same storage pattern).
 */

export type MonitorSettings = {
  theme: "dark" | "light";
  font: "normal" | "small";
  onboarded: boolean;
  notify: { results: boolean; next: boolean };
  /** "Not now" on the home screen's notification card. */
  notifyLater: boolean;
};

import { SETTINGS_KEY } from "./monitor-settings-boot";
export { SETTINGS_KEY };
const EVENT = "vex-scout:settings-changed";
export const DEFAULT_SETTINGS: MonitorSettings = {
  theme: "light",
  font: "normal",
  onboarded: false,
  notify: { results: true, next: true },
  notifyLater: false,
};

export function readSettings(): MonitorSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    const p = raw ? (JSON.parse(raw) as Partial<MonitorSettings>) : {};
    return {
      theme: p.theme === "dark" ? "dark" : "light",
      font: p.font === "small" ? "small" : "normal",
      onboarded: p.onboarded === true,
      notify: {
        results: p.notify?.results !== false,
        next: p.notify?.next !== false,
      },
      notifyLater: p.notifyLater === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function applySettings(s: MonitorSettings) {
  const html = document.documentElement;
  html.classList.toggle("dark", s.theme === "dark");
  if (s.font === "small") html.dataset.font = "small";
  else delete html.dataset.font;
}

export function useMonitorSettings(): {
  settings: MonitorSettings;
  ready: boolean;
  update: (patch: Partial<MonitorSettings>) => void;
} {
  const [settings, setSettings] = useState<MonitorSettings>(DEFAULT_SETTINGS);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const read = () => {
      setSettings(readSettings());
      setReady(true);
    };
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener("storage", read);
    return () => {
      window.removeEventListener(EVENT, read);
      window.removeEventListener("storage", read);
    };
  }, []);
  const update = useCallback((patch: Partial<MonitorSettings>) => {
    const next = { ...readSettings(), ...patch };
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // private mode — still apply for this visit
    }
    applySettings(next);
    setSettings(next);
    window.dispatchEvent(new CustomEvent(EVENT));
  }, []);
  return { settings, ready, update };
}
