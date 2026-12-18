import { cn } from "@/lib/utils";
import { countryFlag } from "@/lib/country-flags";
import { ALLIANCE_CHIP, ALLIANCE_CHIP_SUB, type Alliance } from "@/lib/alliance";

export type TeamRef = {
  number: string;
  name?: string | null;
  country?: string | null;
  /** Rank at the current event, when known. */
  rank?: number | null;
};

/**
 * One team, everywhere it appears in a match: flag · number · name · rank,
 * tinted by alliance side. Shared — don't hand-roll team pills.
 */
export function TeamChip({
  team,
  alliance = "none",
  highlight = false,
  className,
}: {
  team: TeamRef;
  alliance?: Alliance;
  /** Our own team — bold outline so it stands out in a row. */
  highlight?: boolean;
  className?: string;
}) {
  const flag = team.country ? countryFlag(team.country) : "";
  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md border px-2 py-1",
        ALLIANCE_CHIP[alliance],
        highlight && "ring-2 ring-primary/60",
        className,
      )}
    >
      {flag && (
        <span className="shrink-0 text-base leading-none" title={team.country ?? undefined}>
          {flag}
        </span>
      )}
      <span className="shrink-0 font-mono text-sm font-semibold">{team.number}</span>
      {team.name && <span className={cn("min-w-0 truncate text-xs", ALLIANCE_CHIP_SUB[alliance])}>{team.name}</span>}
      {team.rank != null && (
        <span className="shrink-0 rounded bg-black/25 px-1 font-mono text-[11px] font-semibold">
          #{team.rank}
        </span>
      )}
    </span>
  );
}
