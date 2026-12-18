import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLoader } from "./brand-loader";

type LoadingStateProps = {
  label?: React.ReactNode;
  /**
   * sm: tight inline spinner (h-3.5 + text-xs). Use inside cards / sections.
   * md: CodeLab logo loader fixed to the middle of the screen. Page placeholder.
   */
  size?: "sm" | "md";
  className?: string;
};

/**
 * Standard inline loading indicator: spinner + optional label.
 */
export function LoadingState({
  label = "Loading…",
  size = "sm",
  className,
}: LoadingStateProps) {
  if (size === "md") {
    return (
      // Page loader: CodeLab logo filling with water, centred on the screen
      // itself (fixed to the viewport, not the space left under the header).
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
  }
  return (
    <div
      className={cn(
        "flex items-center gap-2 text-xs text-muted-foreground",
        className,
      )}
    >
      <Loader2 className="h-3.5 w-3.5 animate-spin" />
      {label}
    </div>
  );
}
