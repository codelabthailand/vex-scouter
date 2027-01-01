"use client";

import { useCallback, useEffect, useState } from "react";
import { isNavItemActive, type NavItem } from "@/lib/nav";

/*
 * App-style bottom tabs: each tab remembers the last screen you were on
 * (per visit — sessionStorage). Tapping another tab returns to its last
 * screen; tapping the tab you're already on goes back to its root.
 * The highlighted tab is the one you tapped, even when its screens live
 * under another tab's path (e.g. a team opened from "My teams").
 * Events tab (owner, 1 Jan 2027): a whole event always belongs to it, also
 * when opened from "My teams"; its root is the live event (`liveEvent`), and
 * only screens of a live event are remembered.
 */

const EVENTS = "/monitor";
const isEventScreen = (path: string) => /^\/monitor\/\d+$/.test(path);

const KEY = "vex-scout:tab-memory";
type Memory = { current: string | null; paths: Record<string, string> };

function read(): Memory {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Memory) : { current: null, paths: {} };
  } catch {
    return { current: null, paths: {} };
  }
}
function write(m: Memory) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    // private mode — tabs just behave like plain links
  }
}

export function useTabMemory(tabs: NavItem[], pathname: string, otherPages: NavItem[] = [], liveEvent: { ids: number[]; href: string } | null = null) {
  const [mem, setMem] = useState<Memory>({ current: null, paths: {} });

  // Every navigation: decide the owning tab, remember its last screen.
  useEffect(() => {
    const m = read();
    // A page of another menu (More → Settings, Age Check…): no tab owns it.
    if (otherPages.some((t) => isNavItemActive(t, pathname))) {
      m.current = null;
      write(m);
      const id0 = requestAnimationFrame(() => setMem({ ...m }));
      return () => cancelAnimationFrame(id0);
    }
    const root = tabs.find((t) => t.href === pathname);
    const owner =
      root?.href ??
      (m.current === "/" && isEventScreen(pathname) ? EVENTS : null) ??
      (m.current && tabs.some((t) => t.href === m.current) ? m.current : null) ??
      tabs.find((t) => isNavItemActive(t, pathname))?.href ??
      null;
    if (owner) {
      m.current = owner;
      m.paths[owner] = pathname + window.location.search;
    }
    write(m);
    const id = requestAnimationFrame(() => setMem(m));
    return () => cancelAnimationFrame(id);
  }, [pathname, tabs, otherPages]);

  /** Where a tab button goes: its root if already active, else its last screen. */
  const hrefFor = useCallback(
    (tab: NavItem) => {
      const last = mem.paths[tab.href];
      if (tab.href === EVENTS) {
        const inLive = !!last && !!liveEvent?.ids.some((id) => new RegExp(`^/monitor/${id}(/|\\?|$)`).test(last));
        return inLive && mem.current !== EVENTS ? last : (liveEvent?.href ?? EVENTS);
      }
      if (tab.href === mem.current) return tab.href;
      // Never send a tab back into a More page (stale memory from before).
      const lastPath = last?.split("?")[0] ?? "";
      if (!last || otherPages.some((t) => isNavItemActive(t, lastPath))) return tab.href;
      return last;
    },
    [mem, otherPages, liveEvent],
  );
  /** Call on tap so the destination screen is owned by this tab. */
  const select = useCallback((tab: NavItem) => {
    const m = read();
    m.current = tab.href;
    write(m);
  }, []);
  const isActive = useCallback(
    (tab: NavItem) =>
      mem.current
        ? mem.current === tab.href
        : !otherPages.some((t) => isNavItemActive(t, pathname)) && isNavItemActive(tab, pathname),
    [mem, pathname, otherPages],
  );
  return { hrefFor, select, isActive };
}
