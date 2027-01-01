"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { eventHref, pickLive, useFollowedEvents } from "@/lib/followed-events";
import { useTabMemory } from "@/lib/tab-memory";
import { ChevronRight, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  APP_NAME,
  APP_TAGLINE,
  PRIMARY_NAV,
  TOOLS_NAV,
  isAnyActive,
  type NavItem,
} from "@/lib/nav";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useMonitorText } from "@/lib/i18n/monitor";

const MAX_WIDTHS = {
  // Phone-app frame (coach monitor): stays phone-width on desktop too.
  app: "max-w-lg",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "5xl": "max-w-5xl",
  "7xl": "max-w-7xl",
} as const;

type MaxWidth = keyof typeof MAX_WIDTHS;

export function AppShell({
  children,
  maxWidth = "7xl",
  bare = false,
}: {
  children: React.ReactNode;
  maxWidth?: MaxWidth;
  /** Phone-app screen: no brand top bar / footer — the page draws its own
   *  sticky AppHeader (back · title · action). */
  bare?: boolean;
}) {
  return (
    <div className={cn("min-h-screen text-foreground", bare ? "app-stage" : "bg-background")}>
      {!bare && <TopBar />}
      {/* Wrapper holds main + footer so pb-24 clears the fixed BottomTabBar
          for the LAST in-flow element on the page (the footer). */}
      <div className={cn("pb-24", bare && "app-column")}>
        <main
          className={cn(
            "mx-auto w-full px-4",
            bare ? "pb-6" : "py-6 sm:px-6 sm:py-8",
            MAX_WIDTHS[maxWidth],
          )}
        >
          {children}
        </main>
        {!bare && <Footer />}
      </div>
      <BottomTabBar />
    </div>
  );
}

function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("font-bold tracking-tight leading-tight", className)}>
      <span>VEX</span>{" "}
      <span>Hub</span>
    </span>
  );
}

function TopBar() {
  return (
    <header
      className={cn(
        "sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur",
        "after:absolute after:inset-x-0 after:-bottom-px after:h-0.5",
        "after:bg-linear-to-r after:from-brand-orange after:via-primary after:to-brand-orange",
        "after:opacity-70",
      )}
    >
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6 sm:py-3">
        <Link
          href="/"
          aria-label={APP_NAME}
          className="flex min-w-0 items-center gap-2 transition-opacity hover:opacity-80"
        >
          <Image
            src="/logo.svg"
            alt=""
            width={32}
            height={32}
            priority
            className="h-8 w-8 shrink-0 sm:h-9 sm:w-9"
          />
          <BrandMark className="text-base sm:text-lg" />
        </Link>
      </div>
    </header>
  );
}

/**
 * iOS home-screen app: after the keyboard closes (or the viewport changes),
 * WebKit can leave `position: fixed` elements offset, so the bottom bar rode
 * up with the cards until the app was relaunched (owner, 19 Dec 2026).
 * Re-applying the scroll position makes WebKit re-anchor fixed elements.
 */
function useFixedReanchor() {
  useEffect(() => {
    const vv = window.visualViewport;
    let id = 0;
    const nudge = () => {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => window.scrollTo(window.scrollX, window.scrollY));
    };
    const onFocusOut = (e: FocusEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) setTimeout(nudge, 50);
    };
    vv?.addEventListener("resize", nudge);
    window.addEventListener("focusout", onFocusOut);
    window.addEventListener("orientationchange", nudge);
    document.addEventListener("visibilitychange", nudge);
    return () => {
      cancelAnimationFrame(id);
      vv?.removeEventListener("resize", nudge);
      window.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("orientationchange", nudge);
      document.removeEventListener("visibilitychange", nudge);
    };
  }, []);
}

function BottomTabBar() {
  useFixedReanchor();
  const pathname = usePathname();
  const { t } = useMonitorText();
  const followed = useFollowedEvents();
  const liveEvent = useMemo(() => {
    const now = pickLive(followed);
    return now && { ids: followed.filter((e) => e.timing === "live").map((e) => e.event.id), href: eventHref(now) };
    // pathname: opening another live event changes which one is "last".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followed, pathname]);
  // Each tab remembers its last screen; tapping the active tab → its root.
  const tabs = useTabMemory(PRIMARY_NAV, pathname, TOOLS_NAV, liveEvent);
  const [more, setMore] = useState(false);
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-lg bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--border)]">
      <div className="mx-auto flex h-[var(--tabbar-h)] w-full max-w-lg items-stretch px-2">
        {PRIMARY_NAV.map((item) => (
          <TabLink
            key={item.href}
            item={item}
            label={t[item.label]}
            href={tabs.hrefFor(item)}
            active={!more && tabs.isActive(item)}
            onSelect={() => tabs.select(item)}
          />
        ))}
        <button
          type="button"
          onClick={() => setMore(true)}
          aria-haspopup="dialog"
          data-active={more || isAnyActive(TOOLS_NAV, pathname)}
          className="app-tab"
        >
          <span className="app-tab-icon">
            <LayoutGrid className="h-5 w-5" />
          </span>
          <span className="app-tab-label">{t.navMore}</span>
        </button>
      </div>
      <MoreSheet open={more} onOpenChange={setMore} />
    </nav>
  );
}

function TabLink({
  item,
  label,
  href,
  active,
  onSelect,
}: {
  item: NavItem;
  label: string;
  href: string;
  active: boolean;
  onSelect: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link href={href} onClick={onSelect} aria-current={active ? "page" : undefined} data-active={active} className="app-tab">
      <span className="app-tab-icon">
        <Icon className="h-5 w-5" />
      </span>
      <span className="app-tab-label">{label}</span>
    </Link>
  );
}

/** Last tab: slides up over the current screen, one row + one line each. */
function MoreSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t } = useMonitorText();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" aria-describedby={undefined}>
        <DialogTitle className="pr-10">{t.navMore}</DialogTitle>
        <ul className="divide-y divide-border">
          {TOOLS_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link href={item.href} onClick={() => onOpenChange(false)} className="flex items-center gap-3 py-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-muted text-primary">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold">{t[item.label]}</span>
                    {item.hint && <span className="block text-sm text-muted-foreground">{t[item.hint]}</span>}
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function Footer() {
  return (
    <footer className="mt-10 border-t border-border/60">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-1">
            <BrandMark className="text-sm" />
            <p className="max-w-xl text-xs text-muted-foreground leading-relaxed">
              {`${APP_TAGLINE} Find your team's events, scout opponents, compare awards, and check competition eligibility — all in one place.`}
            </p>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Data from RobotEvents API · Not affiliated with REC Foundation
          </p>
        </div>
      </div>
    </footer>
  );
}

/**
 * Standard page title row. Pages can compose their own content after this.
 * Use `actions` for page-level buttons on the right side.
 */
export function PageHeader({
  title,
  subtitle,
  badge,
  actions,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
