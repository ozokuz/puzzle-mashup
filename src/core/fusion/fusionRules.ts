import type { LockLimits } from "../falling";
import { GAME_MODES, type GameMode } from "../gameModes";

/** GDD 4.3, with the provisional values of issue #3 where it gives none. All times are frames. */
export const FUSION_WIDTH = 8;
export const FUSION_VISIBLE_HEIGHT = 16;
/** Two hidden rows on top, where pieces appear. */
export const FUSION_HEIGHT = FUSION_VISIBLE_HEIGHT + 2;
/** The middle of the top visible row. A piece at rest here is a top-out. */
export const FUSION_LOSS_COLUMNS = [3, 4] as const;

export const FUSION_RULES = {
  colors: 4,
  nextShown: 5,
  gravity: 30,
  softDrop: 2,
  lock: { groundedFrames: 30, maxResets: 15 } satisfies LockLimits,
  repeatDelay: 10,
  repeatInterval: 2,
  /** Per row that a Tetra piece sinks, unless it was hard dropped. */
  sinkFrames: 2,
  /** How long the shared chain lasts without a clear. It starts once the clear has settled. */
  chainFrames: 30,
  /** What Tetra, Capsule and Panel clears gain per earlier link. */
  unitsPerEarlierLink: 6,
  /** With Capsule: one virus of each color, somewhere in the bottom rows. */
  startingViruses: 4,
  /** One in this many pieces is a helper of each kind. */
  piecesPerHelper: 10,
  /** With Panel: how long swapping can freeze the falling piece, and what every link gives back. */
  swapMeterFrames: 180,
  swapRefillFrames: 45,
} as const;

/** The games that Fusion can combine. */
const FUSION_GAMES: readonly GameMode[] = GAME_MODES;

/** Every way to combine 2–4 of them, each in the order of GAME_MODES. */
export function fusionCombinations(): GameMode[][] {
  const games = GAME_MODES.filter((game) => FUSION_GAMES.includes(game));
  const subsets = games.reduce<GameMode[][]>((all, game) => [...all, ...all.map((some) => [...some, game])], [[]]);
  return subsets.filter((some) => some.length >= 2).sort((a, b) => a.length - b.length);
}
