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
 * given there; the Judged Awards Appendix example (24 teams → 9.6 → 10) rounds
 * UP, so we do too. Notebook / interview / judged awards aren't in data.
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
  /** In how many of the three the team is in the top 3 (of its group). */
  top3: number;
};

const cutOf = (n: number) => Math.max(1, Math.ceil(n * EXCELLENCE_SHARE));

/** Grade groups when the event has more than one Excellence Award, else null. */
export function excellenceGroups(data: SchoolEventDetail): string[] | null {
  const ex = (data.awards ?? []).filter((a) => /^excellence/i.test(a.title));
  if (ex.length < 2) return null;
  return ex.map((a) => a.title.split(/\s+-\s+/)[1]?.trim() ?? "").filter(Boolean);
}

/** Gates of the given teams (our teams' cards). */
export function excellenceRows(data: SchoolEventDetail, ids: Iterable<number>): ExcellenceRow[] {
  const roster = data.roster ?? [];
  const groups = excellenceGroups(data);
  const grades = new Map(roster.map((r) => [r.teamId, r.grade ?? ""]));
  const gradeOf = (id: number) => (groups ? (grades.get(id) ?? "") : "");
  const allIds = roster.length ? roster.map((r) => r.teamId) : data.rankings.map((r) => r.teamId);
  const manyDivisions = data.divisions.filter((d) => d.total > 0).length > 1;

  // Everything that is the same for a whole comparison group is worked out once
  // (Worlds has 800+ teams): group size, qualification order, score lists.
  const size = new Map<string, number>();
  for (const id of allIds) size.set(gradeOf(id), (size.get(gradeOf(id)) ?? 0) + 1);

  const qualPos = new Map<number, { pos: number; of: number }>();
  const lists = new Map<string, typeof data.rankings>();
  for (const r of data.rankings) {
    const key = `${r.divisionId}|${gradeOf(r.teamId)}`;
    lists.set(key, [...(lists.get(key) ?? []), r]);
  }
  for (const list of lists.values())
    for (const r of list) qualPos.set(r.teamId, { pos: list.filter((x) => x.rank < r.rank).length + 1, of: list.length });

  const skills = new Map(data.skillsTable.map((r) => [r.teamId, r]));
  type Field = "total" | "programming";
  const score = (id: number, f: Field) => skills.get(id)?.[f] ?? 0;
  const scores = new Map<string, number[]>();
  const scoresOf = (grade: string, f: Field) => {
    const key = `${f}|${grade}`;
    let list = scores.get(key);
    if (!list) {
      // Teams without a run count as zero.
      list = allIds.filter((x) => gradeOf(x) === grade).map((x) => score(x, f)).sort((a, b) => b - a);
      scores.set(key, list);
    }
    return list;
  };

  return [...ids].map((id) => {
    const grade = gradeOf(id);
    const cut = cutOf(size.get(grade) ?? 0);

    // Qualification: position among peers in the same division's ranking.
    const q = qualPos.get(id);
    const qCut = q && manyDivisions ? cutOf(q.of) : cut;
    const qual: Gate = { pos: q?.pos ?? null, cut: qCut, ok: !!q && q.pos <= qCut, need: null };

    // Skills (driver + programming) and coding (programming only).
    const gate = (f: Field): Gate => {
      const list = scoresOf(grade, f);
      const me = score(id, f);
      const pos = me > 0 ? list.filter((s) => s > me).length + 1 : null;
      const ok = pos != null && pos <= cut;
      return { pos, cut, ok, need: ok ? null : Math.max(1, (list[cut - 1] ?? 0) - me + 1) };
    };

    const skillsGate = gate("total");
    const coding = gate("programming");
    const top3 = [qual, skillsGate, coding].filter((g) => g.pos != null && g.pos <= 3).length;
    return { teamId: id, group: groups ? grade || null : null, qual, skills: skillsGate, coding, top3 };
  });
}

export type ExcellenceContenders = {
  /** Meet all three. */
  pass: ExcellenceRow[];
  /** Exactly one missing: still in reach. */
  close: ExcellenceRow[];
  /** Announced Excellence winners. */
  winners: Set<number>;
};

/**
 * Every team at the event against the gate, best combined position first.
 * That order is only for reading: judges pick the winner, not these numbers.
 * Null until qualification has rankings (a 0-0 table would "pass" by default).
 */
export function excellenceContenders(data: SchoolEventDetail): ExcellenceContenders | null {
  const started = data.rankings.filter((r) => r.played > 0).map((r) => r.teamId);
  if (!started.length) return null;
  const met = (r: ExcellenceRow) => [r.qual, r.skills, r.coding].filter((g) => g.ok).length;
  const share = (r: ExcellenceRow) =>
    [r.qual, r.skills, r.coding].reduce((n, g) => n + (g.pos == null ? 9 : g.pos / g.cut), 0);
  const rows = excellenceRows(data, new Set(started)).sort((a, b) => share(a) - share(b));
  return {
    pass: rows.filter((r) => met(r) === 3),
    close: rows.filter((r) => met(r) === 2),
    winners: new Set((data.awards ?? []).filter((a) => /^excellence/i.test(a.title)).flatMap((a) => a.teamIds)),
  };
}
