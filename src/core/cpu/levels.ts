/** GDD 5.6: five levels, with the middle one as the default. */
export const CPU_LEVELS = [1, 2, 3, 4, 5] as const;
export type CpuLevel = (typeof CPU_LEVELS)[number];
export const DEFAULT_CPU_LEVEL: CpuLevel = 3;

/**
 * What a level changes, the same for every game: speed, how far ahead the CPU looks and how often it
 * makes mistakes. Nothing here touches rules or garbage. Times are simulation frames, never real time.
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
  /** Whether it uses the strongest tactics. Tetra waits for quads and T-spins, and Blob saves up for chains of 6 or more. */
  tactics: boolean;
  /** Panel only: the most swaps it plans at once. With 1, it doesn't aim at garbage either. */
  reach: number;
  /** Panel only: whether it swaps panels under falling ones, to lengthen a chain that is still clearing. */
  extendsChains: boolean;
}

export const CPU_SKILLS: Record<CpuLevel, CpuSkill> = {
  1: { thinkFrames: 48, inputFrames: 12, lookAhead: 1, breadth: 1, mistakePercent: 30, tactics: false, reach: 1, extendsChains: false },
  2: { thinkFrames: 34, inputFrames: 9, lookAhead: 1, breadth: 1, mistakePercent: 16, tactics: false, reach: 2, extendsChains: false },
  3: { thinkFrames: 24, inputFrames: 6, lookAhead: 2, breadth: 3, mistakePercent: 8, tactics: false, reach: 5, extendsChains: false },
  4: { thinkFrames: 15, inputFrames: 4, lookAhead: 2, breadth: 5, mistakePercent: 3, tactics: true, reach: 6, extendsChains: true },
  5: { thinkFrames: 8, inputFrames: 2, lookAhead: 3, breadth: 4, mistakePercent: 0, tactics: true, reach: 6, extendsChains: true },
};
