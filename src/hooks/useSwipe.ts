"use client";

import { useEffect, useRef } from "react";

/**
 * App-style horizontal swipe on a touch screen.
 *   edge: true  → only swipes that START near the left/right screen edge
 *                 (iOS-style back gesture; doesn't fight horizontal scrollers)
 * A swipe = ≥ 70 px sideways, mostly horizontal, within 600 ms.
 * `target` null = the whole window.
 */
export function useSwipe(
  handlers: { onRight?: () => void; onLeft?: () => void },
  opts: { edge?: boolean; target?: React.RefObject<HTMLElement | null>; enabled?: boolean } = {},
) {
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });
  const { edge = false, target, enabled = true } = opts;

  useEffect(() => {
    if (!enabled) return;
    const el: HTMLElement | Window = target?.current ?? window;
    let start: { x: number; y: number; t: number } | null = null;
    const EDGE = 32;

    const onStart = (e: Event) => {
      const touch = (e as TouchEvent).touches[0];
      if (!touch) return;
      if (edge && touch.clientX > EDGE && touch.clientX < window.innerWidth - EDGE) {
        start = null;
        return;
      }
      start = { x: touch.clientX, y: touch.clientY, t: Date.now() };
    };
    const onEnd = (e: Event) => {
      if (!start) return;
      const touch = (e as TouchEvent).changedTouches[0];
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const fast = Date.now() - start.t < 600;
      start = null;
      if (!fast || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
      if (dx > 0) ref.current.onRight?.();
      else ref.current.onLeft?.();
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchend", onEnd);
    };
  }, [edge, target, enabled]);
}
