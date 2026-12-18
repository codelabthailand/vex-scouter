import type { Match } from "@/lib/robotevents/schemas";

/*
 * OPR / DPR / CCWM from qualification scores (RobotEvents doesn't publish them).
 * Least squares over every scored alliance: the sum of the teams' OPR should
 * equal the alliance score (DPR: the opponents' score). CCWM = OPR − DPR.
 * IQ teamwork has one shared score per pair → OPR only.
 */

export type PowerRating = { opr: number; dpr: number | null; ccwm: number | null };

export const scored = (m: Match) => !!m.scored || m.alliances.some((a) => (a.score ?? 0) > 0);

/** Solve (AᵀA + λI) x = Aᵀb; rows = team-index lists, λ keeps it solvable early on. */
function solve(rows: number[][], b: number[], n: number): number[] {
  const M = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  rows.forEach((r, k) => {
    for (const i of r) {
      for (const j of r) M[i][j] += 1;
      M[i][n] += b[k];
    }
  });
  for (let i = 0; i < n; i++) M[i][i] += 1e-3;
  // Gaussian elimination with partial pivoting.
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c] || 1e-9;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      if (!f) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / (row[i] || 1e-9));
}

/** Ratings per team id for ONE division's qualification matches. */
export function powerRatings(matches: Match[], coop: boolean): Map<number, PowerRating> {
  const games = matches.filter((m) => m.round === 2 && scored(m));
  const index = new Map<number, number>();
  const idx = (id: number) => {
    if (!index.has(id)) index.set(id, index.size);
    return index.get(id)!;
  };
  const off: number[][] = [];
  const offB: number[] = [];
  const defB: number[] = [];
  for (const m of games) {
    if (coop) {
      const ids = m.alliances.flatMap((a) => (a.teams ?? []).map((x) => idx(x.team.id)));
      off.push(ids);
      offB.push(Math.max(...m.alliances.map((a) => a.score ?? 0)));
      continue;
    }
    for (const a of m.alliances) {
      const other = m.alliances.find((o) => o !== a);
      off.push((a.teams ?? []).map((x) => idx(x.team.id)));
      offB.push(a.score ?? 0);
      defB.push(other?.score ?? 0);
    }
  }
  const out = new Map<number, PowerRating>();
  if (!off.length) return out;
  const n = index.size;
  const opr = solve(off, offB, n);
  const dpr = coop ? null : solve(off, defB, n);
  for (const [id, i] of index) {
    const o = round1(opr[i]);
    const d = dpr ? round1(dpr[i]) : null;
    out.set(id, { opr: o, dpr: d, ccwm: d == null ? null : round1(o - d) });
  }
  return out;
}

const round1 = (x: number) => Math.round(x * 10) / 10;
