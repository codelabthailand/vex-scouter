import {
  BookOpen,
  Cake,
  Settings,
  Search,
  Trophy,
  CalendarDays,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  /** Keys in the monitor dictionary (Thai / English). */
  label: "navTeams" | "navResults" | "navEvents" | "navFind" | "navAge" | "navGuide" | "settings";
  hint?: "navResultsHint" | "navAgeHint" | "navGuideHint" | "navSettingsHint";
  icon: LucideIcon;
  /**
   * Additional route prefixes that should mark this item as active.
   * Example: a tab stays active on its sub-pages.
   */
  activeFor?: string[];
};

// Primary nav — always visible in the bottom tab bar.
export const PRIMARY_NAV: NavItem[] = [
  // Home: how my team(s) are doing, one or many.
  { href: "/", label: "navTeams", icon: Users, activeFor: ["/teams"] },
  // Every event my teams enter.
  { href: "/monitor", label: "navEvents", icon: CalendarDays },
  // Any team number → its events → the live event screen (no league pick).
  { href: "/find", label: "navFind", icon: Search },
];

// More — the sheet behind the last tab, one row + one line each.
// Rankings live in each event's "Ranking" tab; Compare removed (owner).
export const TOOLS_NAV: NavItem[] = [
  // What CodeLab teams have won this season, event by event.
  { href: "/results", label: "navResults", hint: "navResultsHint", icon: Trophy },
  { href: "/age-check", label: "navAge", hint: "navAgeHint", icon: Cake },
  // What Rank / WP / OPR / CCWM … mean (bilingual, follows Settings).
  { href: "/guide", label: "navGuide", hint: "navGuideHint", icon: BookOpen },
  // Coach-monitor settings (teams I coach, text size, theme, language).
  { href: "/settings", label: "settings", hint: "navSettingsHint", icon: Settings },
];

export const ALL_NAV: NavItem[] = [...PRIMARY_NAV, ...TOOLS_NAV];

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`))) {
    return true;
  }
  return (item.activeFor ?? []).some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export function isAnyActive(items: NavItem[], pathname: string): boolean {
  return items.some((i) => isNavItemActive(i, pathname));
}

export const APP_NAME = "VEX Hub";
export const APP_TAGLINE = "All-in-one toolkit for VEX Robotics teams.";
