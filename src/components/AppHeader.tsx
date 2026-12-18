"use client";

import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSwipe } from "@/hooks/useSwipe";

/**
 * Phone-app screen header (use with <AppShell bare>): sticky, back chevron,
 * title of what you're looking at (event name, team…), optional subtitle and
 * a right-side action. Swipe in from the left edge = back, like iOS.
 * `back` = the parent screen's path (owner: back goes UP the screen tree,
 * never through history — tab memory can restore a deep page whose history
 * belongs to another tab). Omit on a root screen.
 */
export function AppHeader({
  title,
  subtitle,
  back,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  back?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const goBack = () => {
    if (back) router.push(back);
  };
  useSwipe({ onRight: goBack }, { edge: true, enabled: !!back });

  return (
    <header
      className={cn(
        "sticky top-0 z-30 -mx-4 mb-3 flex min-h-14 items-center gap-1 bg-background/90 px-2 py-2 shadow-[0_6px_12px_-8px_rgb(0_0_0/0.6)] backdrop-blur",
        className,
      )}
    >
      {back ? (
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary hover:bg-muted"
        >
          <ChevronLeft className="h-7 w-7" />
        </button>
      ) : (
        <span className="w-2 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-base font-semibold leading-snug">{title}</div>
        {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
