import { mixSeed } from "../random";
import type { CpuCharacter, ReportOptions } from "./planner";

/** One way to place one piece. */
export interface Candidate<Plan, Node> {
  plan: Plan;
  /** Everything gained on the way here, plus how good the board looks now. */
  score: number;
  /** The board afterwards. Built only for candidates that are followed further. */
  open(): Node;
}

/** How far a search looks, and what decides where that finds no real difference. */
export interface Limits extends Pick<CpuCharacter, "lookAhead" | "breadth"> {
  /** "none" is for a game whose CPUs never have one. Of exactly equal ends, it takes the one found first. */
  preference: CpuCharacter["preference"] | "none";
}

/**
 * Scores less than this apart are about equally good, and there a CPU's own preference may decide. It is little in every
 * planner's points: two blobs of a color side by side make 12, three of a color in a row in Capsule 25, and a gap in
 * Tetra costs over 100. With 12, prepared boards were played differently more often. See docs/reports/spec-58/cpu-preferences.md.
 */
const PREFERENCE_POINTS = 4;
/** Preferences are multiples of 1/256 of a point, so that they are exact. */
const PREFERENCE_STEPS = PREFERENCE_POINTS * 256;

/** What a CPU likes about the placement at this place of the planner's list, in points. */
const liking = (preference: Limits["preference"], index: number) =>
  typeof preference === "number" ? (mixSeed(preference, index) % PREFERENCE_STEPS) / 256 : 0;

/**
 * Looks several pieces ahead, following only the best few placements at each step. `expand` lists every
 * placement of the piece at this depth, or nothing where no further piece is visible. A frame of thinking has
 * time for `perFrame` expansions, and the first one takes a frame of its own. The plans are for the first piece, best first. `report` is for tools: see `CpuPlanner`.
 */
export function* beamSearch<Plan, Node>(
  root: Node,
  { lookAhead, breadth, preference }: Limits,
  expand: (node: Node, depth: number) => Candidate<Plan, Node>[],
  report?: ReportOptions<Plan>,
  perFrame = 1,
): Generator<void, Plan[]> {
  const first = expand(root, 0)
    .map((candidate, index) => ({ candidate, preference: liking(preference, index) }))
    .sort((a, b) => b.candidate.score - a.candidate.score);
  let beam: { candidate: Candidate<Plan, Node>; first: number }[] = first.slice(0, breadth).map(({ candidate }, index) => ({ candidate, first: index }));
  let expansions = 0;
  /** The best score that each first placement has led to at the depth reached so far. */
  let reached = new Map(first.map(({ candidate }, index) => [index, candidate.score]));
  const ahead = report && new Map<number, { score: number; pieces: number }>();
  for (let depth = 1; depth < lookAhead; depth++) {
    const further: typeof beam = [];
    for (const { candidate, first: index } of beam) {
      if (expansions++ % perFrame === 0) yield;
      for (const next of expand(candidate.open(), depth)) further.push({ candidate: next, first: index });
    }
    if (further.length === 0) break;
    beam = bestOf(further, breadth);
    reached = new Map();
    for (const { candidate, first: index } of further) reached.set(index, Math.max(reached.get(index) ?? -Infinity, candidate.score));
    if (ahead) for (const [index, score] of reached) ahead.set(index, { score, pieces: depth + 1 });
  }
  // The placement that leads to the best end comes first, and the rest stay in their first order. Only here does the
  // preference count, so it never keeps the search from finding something better.
  let best = beam[0]?.first ?? 0;
  if (preference !== "none") {
    let most = -Infinity;
    for (const [index, score] of reached) {
      const total = score + first[index]!.preference;
      if (total > most) [best, most] = [index, total];
    }
  }
  const ranked = [...first.slice(best, best + 1), ...first.slice(0, best), ...first.slice(best + 1)];
  report?.(ranked.map((option) => {
    const { candidate: { plan, score }, preference } = option;
    return { plan, score, scoreKind: "placement", ahead: ahead!.get(first.indexOf(option)) ?? null, preference };
  }));
  return ranked.map(({ candidate }) => candidate.plan);
}

/** The best few, best first, and in their given order where they are equal. Quicker than sorting all of them. */
function bestOf<Entry extends { candidate: { score: number } }>(entries: readonly Entry[], count: number): Entry[] {
  const best: Entry[] = [];
  for (const entry of entries) {
    const { score } = entry.candidate;
    if (best.length === count && score <= best[count - 1]!.candidate.score) continue;
    let at = best.length;
    while (at > 0 && best[at - 1]!.candidate.score < score) at--;
    best.splice(at, 0, entry);
    if (best.length > count) best.pop();
  }
  return best;
}
