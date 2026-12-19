"use client";

import { cn, shortText } from "@/lib/utils";
import { fmtRecord } from "@/lib/school-match";
import { useOpenTeamStats } from "@/components/TeamStats";
import { Flag } from "@/components/Flag";
import { ALLIANCE_CHIP, ALLIANCE_CHIP_SUB, type Alliance } from "@/lib/alliance";

export type TeamRef = {
  number: string;
  name?: string | null;
  country?: string | null;
  /** Rank at the current event, when known. */
  rank?: number | null;
  /** V5 win/loss/tie at the current event (IQ has none). */
  record?: { w: number; l: number; t: number } | null;
  /** IQ average qualification score at the current event (IQ has no W-L-T). */
  avg?: number | null;
  /** School / organization (team screen header; not drawn in the chip). */
  org?: string | null;
};

/**
 * One team, everywhere it appears in a match: flag · number · name · rank,
 * tinted by alliance side. Shared — don't hand-roll team pills.
 */
export function TeamChip({
  team,
  alliance = "none",
  highlight = false,
  variant = "chip",
  program,
  seasonId,
  eventId,
  eventName,
  eventNames,
  maxName,
  size = "md",
  className,
}: {
  team: TeamRef;
  /** Cut the team name to this many characters (+ "…") so chips share a line. */
  maxName?: number;
  /** Give the program (VIQRC/V5RC) to make the chip open the team's stats. */
  program?: string;
  seasonId?: number | null;
  /** Open stats on the "this event" tab of that event. */
  eventId?: number;
  eventName?: string;
  /** Team refs at that event (flags/ranks for the dialog's match list). */
  eventNames?: Record<string, TeamRef>;
  alliance?: Alliance;
  /** Our own team — bold outline so it stands out in a row. */
  highlight?: boolean;
  /** "plain" = no box/border (screen titles); "chip" = pill (default);
   *  "compact" = number + rank only, small pill (dense rows like played matches —
   *  owner: show each team's rank there too). */
  variant?: "chip" | "plain" | "compact";
  /** "lg" = header size (team card / team screen title): every part one step up. */
  size?: "md" | "lg";
  className?: string;
}) {
  const openTeam = useOpenTeamStats();
  const clickable = !!(openTeam && program && !team.number.startsWith("#"));
  const lg = size === "lg";
  const Tag = clickable ? "button" : "span";
  return (
    <Tag
      {...(clickable
        ? {
            type: "button" as const,
            onClick: (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              openTeam!({ number: team.number, program: program!, seasonId, eventId, eventName, names: eventNames });
            },
          }
        : {})}
      className={cn(
        "inline-flex min-w-0 max-w-full items-center text-left",
        lg ? "gap-2" : "gap-1.5",
        variant === "chip"
          ? ["rounded-md border px-2 py-1", ALLIANCE_CHIP[alliance]]
          : variant === "compact"
            ? ["rounded border px-1.5 py-0.5", ALLIANCE_CHIP[alliance]]
            : "border-0 bg-transparent p-0",
        variant === "chip" && highlight && "ring-2 ring-primary/60",
        clickable && "cursor-pointer transition-[filter] hover:brightness-125",
        className,
      )}
    >
      {/* White ring only on an alliance-coloured chip — a red flag on a red chip vanishes. */}
      {variant !== "compact" && (
        <Flag
          country={team.country}
          className={cn(alliance !== "none" && "ring-1 ring-white", lg && "h-3.5 w-5")}
        />
      )}
      <span className={cn("shrink-0 font-mono font-semibold", lg ? "text-lg" : "text-sm")}>{team.number}</span>
      {variant !== "compact" && team.name && (
        <span className={cn("min-w-0 truncate", lg ? "text-base" : "text-xs", ALLIANCE_CHIP_SUB[alliance])}>
          {maxName ? shortText(team.name, maxName) : team.name}
        </span>
      )}
      {variant === "compact" && team.rank != null && <span className="rank-badge">#{team.rank}</span>}
      {variant !== "compact" && (team.rank != null || team.record || team.avg != null) && (
        <span className={lg ? "rank-badge-lg" : "rank-badge"}>
          {team.rank != null && `#${team.rank}`}
          {team.rank != null && (team.record || team.avg != null) && " · "}
          {team.record ? fmtRecord(team.record) : team.avg != null && team.avg.toFixed(1)}
        </span>
      )}
    </Tag>
  );
}
