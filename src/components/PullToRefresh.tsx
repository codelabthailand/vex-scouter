"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { BrandLoader } from "@/components/ui/brand-loader";
import { cn } from "@/lib/utils";

/**
 * App-style pull to refresh (replaces refresh buttons in the monitor).
 * At the top of the page, drag down: the screen follows the finger, an icon
 * shows at the top; release past the threshold → it holds with a spinner
 * while `onRefresh()` runs, then snaps back.
 * (Inline style only for the live drag distance — a per-frame value.)
 */
const THRESHOLD = 64;
const MAX_PULL = 96;

export function PullToRefresh({
  onRefresh,
  children,
}: {
  onRefresh: () => Promise<unknown>;
  children: React.ReactNode;
}) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fresh, setFresh] = useState(false); // just refreshed → content fades in
  const start = useRef<{ y: number; x: number } | null>(null);
  const pullRef = useRef(0);
  const busyRef = useRef(false);
  const refreshRef = useRef(onRefresh);
  useEffect(() => {
    refreshRef.current = onRefresh;
  });

  useEffect(() => {
    const onStart = (e: TouchEvent) => {
      if (busyRef.current || window.scrollY > 0) return;
      const t = e.touches[0];
      start.current = { y: t.clientY, x: t.clientX };
      setDragging(true);
    };
    const onMove = (e: TouchEvent) => {
      if (!start.current) return;
      const t = e.touches[0];
      const dy = t.clientY - start.current.y;
      const dx = Math.abs(t.clientX - start.current.x);
      if (dy <= 0 || dx > dy || window.scrollY > 0) {
        if (pullRef.current) {
          pullRef.current = 0;
          setPull(0);
        }
        return;
      }
      // Resistance: the screen moves less than the finger.
      const p = Math.min(MAX_PULL, dy * 0.5);
      pullRef.current = p;
      setPull(p);
    };
    const onEnd = async () => {
      if (!start.current) return;
      start.current = null;
      setDragging(false);
      if (pullRef.current >= THRESHOLD) {
        busyRef.current = true;
        setBusy(true);
        setFresh(false);
        setPull(THRESHOLD);
        try {
          await refreshRef.current();
        } finally {
          busyRef.current = false;
          setBusy(false);
          setFresh(true);
          pullRef.current = 0;
          setPull(0);
        }
      } else {
        pullRef.current = 0;
        setPull(0);
      }
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    // iOS cancels a gesture (system swipe, app switch, alert) with touchcancel,
    // not touchend — without this the page stayed pulled down until reload.
    const onCancel = () => {
      if (!start.current) return;
      start.current = null;
      setDragging(false);
      if (!busyRef.current) {
        pullRef.current = 0;
        setPull(0);
      }
    };
    window.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, []);

  const ready = pull >= THRESHOLD;
  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
        style={{ height: pull, opacity: pull ? 1 : 0 }}
        aria-hidden={!busy}
      >
        <span className="mt-3 flex h-9 w-9 items-center justify-center rounded-full bg-card text-primary shadow-md">
          {busy ? (
            <BrandLoader className="h-5" />
          ) : (
            <ArrowDown className={cn("h-5 w-5 transition-transform", ready && "rotate-180")} />
          )}
        </span>
      </div>
      <div
        className={cn(!dragging && "transition-transform duration-200", busy ? "ptr-busy" : fresh && "ptr-done")}
        style={{ transform: pull ? `translateY(${pull}px)` : undefined }}
      >
        {children}
      </div>
    </div>
  );
}
