import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLoader } from "./brand-loader";

type LoadingStateProps = {
  label?: React.ReactNode;
  /**
   * sm: tight inline spinner (h-3.5 + text-xs). Use inside cards / sections.
   * md: large centered (h-5 + text-base + py-12). Use as a page placeholder.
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
      // Page loader: CodeLab logo filling with water, centred on screen.
      <div
        className={cn(
          "flex min-h-[55vh] flex-col items-center justify-center gap-3 text-muted-foreground",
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
