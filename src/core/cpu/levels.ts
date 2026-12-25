/** GDD 5.6: seven levels, with the middle one as the default. */
export const CPU_LEVELS = [0, 1, 2, 3, 4, 5, 6] as const;
export type CpuLevel = (typeof CPU_LEVELS)[number];
export const DEFAULT_CPU_LEVEL: CpuLevel = 3;

export const CPU_LEVEL_NAMES: Record<CpuLevel, string> = {
  0: "Starter",
  1: "Very Easy",
  2: "Easy",
  3: "Medium",
  4: "Hard",
  5: "Very Hard",
  6: "Insane",
};

/** How many playstyles a CPU knows. Each tier has those of the tiers before it too. See `playstyles.ts`. */
export type PlaystyleTier = "none" | "basic" | "intermediate" | "advanced";

/**
 * What a level changes, the same for every game: speed, how far ahead the CPU looks, how often it makes mistakes and
 * which playstyles it knows. Nothing here touches rules or garbage. Times are simulation frames, never real time.
 */
export interface CpuSkill {
  /** From seeing a new piece to the first input, on average. A search that needs longer delays the input. */
  thinkFrames: number;
  /** From one press to the next. At least 2, because a button must be let go in between. */
  inputFrames: number;
  /** Pieces considered, the current one included. Rules that show fewer limit it. */
  lookAhead: number;
  /** The most promising placements that it follows further ahead. */
  breadth: number;
  /** Chance per decision of taking one of the next best options instead of the best. */
  mistakePercent: number;
  /** The playstyles that it can have. With none, it only clears and survives. With all of them, it also looks one piece further in Tetra. */
  playstyles: PlaystyleTier;
  /** Panel only: the most swaps it plans at once. With 1, it doesn't aim at garbage either. */
  reach: number;
  /** Panel only: whether it swaps panels under falling ones, to lengthen a chain that is still clearing. */
  extendsChains: boolean;
}

export const CPU_SKILLS: Record<CpuLevel, CpuSkill> = {
  0: { thinkFrames: 64, inputFrames: 16, lookAhead: 1, breadth: 1, mistakePercent: 48, playstyles: "none", reach: 1, extendsChains: false },
  1: { thinkFrames: 48, inputFrames: 12, lookAhead: 1, breadth: 1, mistakePercent: 30, playstyles: "none", reach: 1, extendsChains: false },
  2: { thinkFrames: 34, inputFrames: 9, lookAhead: 1, breadth: 1, mistakePercent: 16, playstyles: "basic", reach: 2, extendsChains: false },
  3: { thinkFrames: 29, inputFrames: 7, lookAhead: 2, breadth: 2, mistakePercent: 12, playstyles: "intermediate", reach: 3, extendsChains: false },
  4: { thinkFrames: 24, inputFrames: 6, lookAhead: 2, breadth: 3, mistakePercent: 8, playstyles: "intermediate", reach: 5, extendsChains: false },
  5: { thinkFrames: 15, inputFrames: 4, lookAhead: 2, breadth: 5, mistakePercent: 3, playstyles: "advanced", reach: 6, extendsChains: true },
  6: { thinkFrames: 8, inputFrames: 2, lookAhead: 3, breadth: 4, mistakePercent: 0, playstyles: "advanced", reach: 6, extendsChains: true },
};
