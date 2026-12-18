import type { SchoolEventDetail } from "@/lib/school";

/*
 * Excellence Award performance gate — VEX / Global Robotics & Science
 * Foundation "Award Descriptions" (library.globalrobotics.org, updated
 * 16 Dec 2026; RECF is no longer the source for VEX events):
 *   finishes in the top 40% of teams in
 *   Qualification Rankings, Robot Skills Rankings, and Autonomous Coding
 *   Skills Rankings (coding: with a score above zero);
 *   final rankings — eliminations/finals don't count.
 * Excellence Award Criteria Checklist v1.0 (VEX, 6 Aug 2026): % of the teams
 * at the event, or of the grade when there are two grade-specific Excellence
 * Awards; teams that never ran skills count as zero. No rounding rule is
 * given — we round UP. Notebook / interview / judged awards aren't in data.
 */

export const EXCELLENCE_SHARE = 0.4;

export type Gate = {
  /** Our position in the comparison group (null = not ranked yet). */
  pos: number | null;
  /** Worst position that still passes. */
  cut: number;
  ok: boolean;
  /** Skills: points still needed to pass the team sitting on the cut line. */
  need: number | null;
};

export type ExcellenceRow = {
  teamId: number;
  /** Grade group when the event gives grade-specific Excellence Awards. */
  group: string | null;
  qual: Gate;
  skills: Gate;
  coding: Gate;
};

const cutOf = (n: number) => Math.max(1, Math.ceil(n * EXCELLENCE_SHARE));

/** Grade groups when the event has more than one Excellence Award, else null. */
export function excellenceGroups(data: SchoolEventDetail): string[] | null {
  const ex = (data.awards ?? []).filter((a) => /^excellence/i.test(a.title));
  if (ex.length < 2) return null;
  return ex.map((a) => a.title.split(/\s+-\s+/)[1]?.trim() ?? "").filter(Boolean);
}

export function excellenceRows(data: SchoolEventDetail, ourIds: Set<number>): ExcellenceRow[] {
  const roster = data.roster ?? [];
  const groups = excellenceGroups(data);
  const gradeOf = new Map(roster.map((r) => [r.teamId, r.grade ?? ""]));
  const sameGroup = (a: number, b: number) => !groups || gradeOf.get(a) === gradeOf.get(b);
  const allIds = roster.length ? roster.map((r) => r.teamId) : data.rankings.map((r) => r.teamId);

  return [...ourIds].map((id) => {
    const peers = allIds.filter((x) => sameGroup(x, id));
    const cut = cutOf(peers.length);

    // Qualification: position among peers in the same division's ranking.
    const mine = data.rankings.find((r) => r.teamId === id);
    let qual: Gate = { pos: null, cut, ok: false, need: null };
    if (mine) {
      const div = data.rankings.filter((r) => r.divisionId === mine.divisionId && sameGroup(r.teamId, id));
      const pos = div.filter((r) => r.rank < mine.rank).length + 1;
      const c = data.divisions.filter((d) => d.total > 0).length > 1 ? cutOf(div.length) : cut;
      qual = { pos, cut: c, ok: pos <= c, need: null };
    }

    // Skills (driver + programming) and coding (programming only), peers without runs = 0.
    const score = (tid: number, f: "total" | "programming") =>
      data.skillsTable.find((r) => r.teamId === tid)?.[f] ?? 0;
    const gate = (f: "total" | "programming"): Gate => {
      const list = peers.map((t) => ({ t, s: score(t, f) })).sort((a, b) => b.s - a.s);
      const me = score(id, f);
      const pos = me > 0 ? list.filter((x) => x.s > me).length + 1 : null;
      const line = list[cut - 1]?.s ?? 0;
      const ok = me > 0 && pos != null && pos <= cut;
      return { pos, cut, ok, need: ok ? null : Math.max(1, line - me + 1) };
    };

    return { teamId: id, group: groups ? (gradeOf.get(id) ?? null) : null, qual, skills: gate("total"), coding: gate("programming") };
  });
}
