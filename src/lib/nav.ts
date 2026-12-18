import {
  BookOpen,
  Cake,
  Settings,
  Search,
  Activity,
  Star,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /**
   * Additional route prefixes that should mark this item as active.
   * Example: a tab stays active on its sub-pages.
   */
  activeFor?: string[];
};

// Primary nav — always visible in the bottom tab bar.
export const PRIMARY_NAV: NavItem[] = [
  // Type any team number → its events → the live event screen (no league pick).
  {
    href: "/find",
    label: "Teams",
    icon: Search,
  },
  // Live monitor of your favorite teams' events.
  { href: "/monitor", label: "Monitor", icon: Activity },
  { href: "/watching", label: "Favorites", icon: Star },
];

// More — grouped under a "More" overflow menu in the bottom tab bar.
// Rankings live in each event's "Ranking" tab; Compare removed (owner).
export const TOOLS_NAV: NavItem[] = [
  { href: "/age-check", label: "Age Check", icon: Cake },
  // What Rank / WP / OPR / CCWM … mean (bilingual, follows Settings).
  { href: "/guide", label: "Guide", icon: BookOpen },
  // Coach-monitor settings (teams I coach, text size, theme, language).
  { href: "/settings", label: "Settings", icon: Settings },
];

export const ALL_NAV: NavItem[] = [...PRIMARY_NAV, ...TOOLS_NAV];

export function isNavItemActive(item: NavItem, pathname: string): boolean {
  if (item.href === "/") return pathname === "/";
  if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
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
