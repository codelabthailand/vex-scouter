"use client";

import { useRouter } from "next/navigation";
import Image from "next/image";
import { ChevronLeft } from "lucide-react";
import { APP_NAME } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useSwipe } from "@/hooks/useSwipe";

/**
 * Phone-app screen header (use with <AppShell bare>): red bar like the CodeLab
 * parent app (`app-head`), logo on root screens; sticky, back chevron,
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
        "app-head sticky top-0 z-30 -mx-4 mb-3",
        className,
      )}
    >
      <div className="flex min-h-14 items-center gap-1 px-2 py-1.5">
      {back ? (
        <button
          type="button"
          onClick={goBack}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary hover:bg-muted"
        >
          <ChevronLeft className="h-7 w-7" />
        </button>
      ) : (
        <Image src="/logo.svg" alt="CodeLab" width={28} height={28} priority className="brand-white mx-2 h-7 w-7 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        <div className={back ? "line-clamp-2 text-base font-semibold leading-snug" : "truncate text-xl font-bold leading-relaxed"}>{title}</div>
        {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
      </div>
    </header>
  );
}

/**
 * Quiet header for a screen that is one question ("which teams?"): no red bar,
 * a small brand line (or the back chevron) and the title as a big page heading.
 */
export function AppTitle({ title, back }: { title: React.ReactNode; back?: string }) {
  const router = useRouter();
  const goBack = () => {
    if (back) router.push(back);
  };
  useSwipe({ onRight: goBack }, { edge: true, enabled: !!back });

  return (
    <>
    {/* Installed on iPhone: the clock is white, so its strip stays red (0px high elsewhere). */}
    <div aria-hidden className="app-head sticky top-0 z-30 -mx-4" />
    <header>
      <div className="flex h-14 items-center">
        {back ? (
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="-ml-2.5 flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
        ) : (
          <span className="flex items-center gap-2 text-base font-semibold">
            <Image src="/logo.svg" alt="CodeLab" width={28} height={28} priority className="h-7 w-7" />
            {APP_NAME}
          </span>
        )}
      </div>
      <h1 className="pt-1 text-2xl font-bold leading-snug">{title}</h1>
    </header>
    </>
  );
}
