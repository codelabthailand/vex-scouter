"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { BrandLoader } from "./brand-loader";

type LoadingStateProps = {
  label?: React.ReactNode;
  /**
   * sm: small CodeLab logo loader in its own box. Use inside cards / sections.
   * md: CodeLab logo loader fixed to the middle of the screen. Page placeholder.
   */
  size?: "sm" | "md";
  className?: string;
};

/**
 * THE loading look of the app: the CodeLab logo filling with water. No blinking placeholders, no plain spinners.
 */
export function LoadingState({
  label,
  size = "sm",
  className,
}: LoadingStateProps) {
  if (size === "md") {
    // Page loader: CodeLab logo filling with water, centred on the screen
    // itself. Portalled to <body>: under PullToRefresh the page is moved with
    // `transform`, which makes `fixed` relative to that box → the logo showed
    // at the top instead of the middle (owner, 19 Dec 2026).
    return <PageLoader label={label} className={className} />;
  }
  return (
    <div className={cn("flex items-center justify-center gap-3 py-2 text-sm text-muted-foreground", className)}>
      <BrandLoader className="h-10" />
      {label}
    </div>
  );
}

const noop = () => () => {};

function PageLoader({ label, className }: { label: React.ReactNode; className?: string }) {
  // true only in the browser (no portal during SSR → no hydration mismatch).
  const mounted = React.useSyncExternalStore(noop, () => true, () => false);
  const node = (
      // Clicks pass through so back / tabs still work while loading.
      <div
        className={cn(
          "pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 text-muted-foreground",
          className,
        )}
      >
        <BrandLoader className="h-20" />
        <span className="text-sm">{label}</span>
      </div>
  );
  return mounted ? createPortal(node, document.body) : node;
}
