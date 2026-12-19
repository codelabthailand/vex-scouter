import type { Match } from "@/lib/robotevents/schemas";
import { powerRatings, scored } from "@/lib/opr";

/*
 * Match prediction from this event's OPR (lib/opr) — one definition for the
 * event screen (built in the browser from allMatches) and the team screen
 * (built by /api/events/:id/team-matches).
 *   V5: margin = ΣOPR(red) − ΣOPR(blue); P(red wins) = Φ(margin / σ), σ = spread
 *       of (real margin − predicted margin) over this division's scored quals.
 *   IQ (one shared score): expected score = mean of the two teams' qualification
 *       averages at this event, ± σ. Never OPR for IQ: splitting a shared score
 *       over ~6 matches per team is unstable (gave 89 for a pair averaging ~180).
 * Too little data (a team with < MIN_PLAYED scored quals, or < MIN_GAMES in the
 * division) → `enough: false`; the UI says "not enough data" instead of a guess.
 */

export const MIN_PLAYED = 3;
const MIN_GAMES = 6;

export type PredictModel = {
  coop: boolean;
  /** V5: OPR per team. */
  opr: Record<string, number>;
  /** IQ: average qualification score per team. */
  avg: Record<string, number>;
  played: Record<string, number>;
  /** Residual spread (margin for V5, score for IQ); null = too few games. */
  sigma: number | null;
};
/** One model per division id ("0" = no division). */
export type PredictModels = Record<string, PredictModel>;

export type Prediction = {
  coop: boolean;
  enough: boolean;
  /** V5: Σ OPR per alliance. */
  red: number | null;
  blue: number | null;
  /** V5: chance red wins, 0..1. */
  pRed: number | null;
  /** IQ: expected shared score. */
  expected: number | null;
  sigma: number | null;
};

const divKey = (m: Match) => String(m.division?.id ?? 0);
const ids = (m: Match, color: "red" | "blue") =>
  (m.alliances.find((a) => a.color?.toLowerCase() === color)?.teams ?? []).map((x) => x.team.id);

/**
 * `officialAvg` (IQ): the ranking's average per team id — the number the chip
 * shows (the official one can drop low scores), so the prediction matches what
 * coaches see. Falls back to the plain mean of scored quals.
 */
export function buildPredictModels(
  matches: Match[],
  coop: boolean,
  officialAvg?: Record<string, number | null | undefined>,
): PredictModels {
  const byDiv = new Map<string, Match[]>();
  for (const m of matches) if (m.round === 2) byDiv.set(divKey(m), [...(byDiv.get(divKey(m)) ?? []), m]);
  const out: PredictModels = {};
  for (const [key, list] of byDiv) {
    const opr: Record<string, number> = {};
    if (!coop) for (const [id, r] of powerRatings(list, false)) opr[String(id)] = r.opr;
    const games = list.filter(scored);
    const played: Record<string, number> = {};
    const total: Record<string, number> = {};
    for (const m of games) {
      const score = Math.max(...m.alliances.map((a) => a.score ?? 0));
      for (const a of m.alliances)
        for (const x of a.teams ?? []) {
          played[x.team.id] = (played[x.team.id] ?? 0) + 1;
          total[x.team.id] = (total[x.team.id] ?? 0) + score;
        }
    }
    const avg: Record<string, number> = {};
    for (const id of Object.keys(total)) avg[id] = officialAvg?.[id] ?? total[id] / played[id];
    const sum = (list: number[]) => list.reduce((n, id) => n + (opr[String(id)] ?? 0), 0);
    const pairMean = (list: number[]) => list.reduce((n, id) => n + (avg[String(id)] ?? 0), 0) / Math.max(1, list.length);
    const resid = games.map((m) => {
      if (coop) {
        const all = m.alliances.flatMap((a) => (a.teams ?? []).map((x) => x.team.id));
        return Math.max(...m.alliances.map((a) => a.score ?? 0)) - pairMean(all);
      }
      const score = (c: "red" | "blue") => m.alliances.find((a) => a.color?.toLowerCase() === c)?.score ?? 0;
      return score("red") - score("blue") - (sum(ids(m, "red")) - sum(ids(m, "blue")));
    });
    const sigma =
      resid.length >= MIN_GAMES ? Math.max(1, Math.sqrt(resid.reduce((n, r) => n + r * r, 0) / (resid.length - 1))) : null;
    out[key] = { coop, opr, avg, played, sigma };
  }
  return out;
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 erf). */
function phi(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

export function predictMatch(models: PredictModels | null | undefined, m: Match): Prediction | null {
  const model = models?.[divKey(m)];
  if (!model) return null;
  const all = m.alliances.flatMap((a) => (a.teams ?? []).map((x) => x.team.id));
  if (!all.length) return null;
  const enough = model.sigma != null && all.every((id) => (model.played[id] ?? 0) >= MIN_PLAYED);
  const sum = (list: number[]) => list.reduce((n, id) => n + (model.opr[String(id)] ?? 0), 0);
  if (model.coop) {
    const expected = all.reduce((n, id) => n + (model.avg[String(id)] ?? 0), 0) / all.length;
    return { coop: true, enough, red: null, blue: null, pRed: null, expected, sigma: model.sigma };
  }
  const red = sum(ids(m, "red"));
  const blue = sum(ids(m, "blue"));
  const pRed = model.sigma ? phi((red - blue) / model.sigma) : null;
  return { coop: false, enough, red, blue, pRed, expected: null, sigma: model.sigma };
}
