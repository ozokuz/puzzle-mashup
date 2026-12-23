import type { CpuSkill } from "./levels";
import type { ReportOptions } from "./planner";

/** One way to place one piece. */
export interface Candidate<Plan, Node> {
  plan: Plan;
  /** Everything gained on the way here, plus how good the board looks now. */
  score: number;
  /** The board afterwards. Built only for candidates that are followed further. */
  open(): Node;
}

/**
 * Looks several pieces ahead, following only the best few placements at each step. `expand` lists every
 * placement of the piece at this depth, or nothing where no further piece is visible. A frame of thinking has
 * time for `perFrame` expansions, and the first one takes a frame of its own. The plans are for the first piece, best first. `report` is for tools: see `CpuPlanner`.
 */
export function* beamSearch<Plan, Node>(
  root: Node,
  { lookAhead, breadth }: Pick<CpuSkill, "lookAhead" | "breadth">,
  expand: (node: Node, depth: number) => Candidate<Plan, Node>[],
  report?: ReportOptions<Plan>,
  perFrame = 1,
): Generator<void, Plan[]> {
  const first = expand(root, 0).sort((a, b) => b.score - a.score);
  let beam = first.slice(0, breadth).map((candidate, index) => ({ candidate, first: index }));
  let expansions = 0;
  const ahead = report && new Map<number, { score: number; pieces: number }>();
  for (let depth = 1; depth < lookAhead; depth++) {
    const further: typeof beam = [];
    for (const { candidate, first: index } of beam) {
      if (expansions++ % perFrame === 0) yield;
      for (const next of expand(candidate.open(), depth)) further.push({ candidate: next, first: index });
    }
    if (further.length === 0) break;
    beam = further.sort((a, b) => b.candidate.score - a.candidate.score).slice(0, breadth);
    if (ahead) {
      const reached = new Map<number, number>();
      for (const { candidate, first: index } of further) reached.set(index, Math.max(reached.get(index) ?? -Infinity, candidate.score));
      for (const [index, score] of reached) ahead.set(index, { score, pieces: depth + 1 });
    }
  }
  // The placement that leads to the best end comes first, and the rest stay in their first order.
  const best = beam[0]?.first ?? 0;
  const ranked = [...first.slice(best, best + 1), ...first.slice(0, best), ...first.slice(best + 1)];
  report?.(ranked.map((candidate) => {
    const { plan, score } = candidate;
    return { plan, score, scoreKind: "placement", ahead: ahead!.get(first.indexOf(candidate)) ?? null };
  }));
  return ranked.map(({ plan }) => plan);
}
