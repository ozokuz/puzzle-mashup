import { describe, expect, test } from "vitest";
import { beamSearch, type Candidate } from "../../../src/core/cpu/beamSearch";

/** A made-up game: the first move is a letter, and the second is worth what `ends` says. */
function choose(ends: Record<string, number>, preference: number | null, atOnce: Record<string, number> = {}): string {
  const expand = (node: string, depth: number): Candidate<string, string>[] =>
    depth === 0 ? Object.keys(ends).map((plan) => ({ plan, score: atOnce[plan] ?? 0, open: () => plan })) : [{ plan: node, score: ends[node]!, open: () => node }];
  const search = beamSearch("", { lookAhead: 2, breadth: 4, preference }, expand);
  for (;;) {
    const step = search.next();
    if (step.done) return step.value[0]!;
  }
}

const PREFERENCES = Array.from({ length: 200 }, (_, i) => i * 7919);
const chosenBy = (ends: Record<string, number>, atOnce?: Record<string, number>) => [...new Set(PREFERENCES.map((own) => choose(ends, own, atOnce)))].sort();

describe("a CPU's own preference", () => {
  test("decides between equally good placements, each time the same way", () => {
    expect(chosenBy({ a: 100, b: 100, c: 100 })).toEqual(["a", "b", "c"]);
    for (const own of PREFERENCES) expect(choose({ a: 100, b: 100 }, own)).toBe(choose({ a: 100, b: 100 }, own));
  });

  test("also decides between nearly equal ones, but never takes a clearly worse one", () => {
    expect(chosenBy({ a: 100, b: 98, c: 96, d: 60 })).toEqual(["a", "b"]);
  });

  test("counts where placements lead, not how they look at first", () => {
    expect(chosenBy({ a: 100, b: 100, c: 96 }, { a: -50, b: 0, c: 50 })).toEqual(["a", "b"]);
  });

  test("never takes a losing placement while another doesn't lose", () => {
    expect(chosenBy({ a: -1e6, b: -1e9, c: -5000 })).toEqual(["c"]);
  });

  test("is left out where a tool asks for the best score", () => {
    expect(choose({ a: 99, b: 100, c: 99 }, null)).toBe("b");
  });
});
