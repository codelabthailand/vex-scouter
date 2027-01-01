import { cn } from "@/lib/utils";
import { awardTitle } from "@/lib/school-match";
import { awardDisplay } from "@/components/EventAwards";

const TIER = { gold: "text-tier-gold", silver: "text-tier-silver", bronze: "text-tier-bronze", outline: "text-muted-foreground" } as const;

/** Awards won at one event, one line each: cup in its tier colour, name, who won (`who`). */
export function AwardLines<A extends { id: number; title: string }>({ awards, who }: { awards: A[]; who?: (a: A) => React.ReactNode }) {
  return (
    <ul className="space-y-2">
      {awards.map((a) => {
        const d = awardDisplay(a.title);
        return (
          <li key={a.id} className="flex items-start gap-2">
            <span className={cn("mt-0.5 shrink-0", TIER[d.variant])}>{d.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold leading-snug">{awardTitle(a.title)}</span>
              {who && <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{who(a)}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
