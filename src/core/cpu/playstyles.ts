// What sets the CPUs of one level apart for a whole match. Nobody sees it but the planners.
import type { BoardSetup, FusionBoardSetup } from "../board";
import type { BoardGame, RulePreset } from "../gameModes";
import { createStream, mixSeed, nextInt, type RandomStream } from "../random";
import type { PlaystyleTier } from "./levels";

/** What a CPU goes for in one game. How each is played is up to that game's planner. */
export type Playstyle =
  /** Tetra. The all clearer, the T-spins of the others and the DT cannon need Modern's bonuses. */
  | "quadBuilder" | "backToBacker" | "allClearer" | "dtCannon" | "fourWide"
  /** Blob: the length of the chains that it saves up for. */
  | "bigThree" | "fiveChains" | "sixChains"
  /** Capsule. */
  | "virusClearer" | "overThreeCombo"
  /** Panel. */
  | "smallChains" | "largeChains"
  /** Fusion. */
  | "fastClearer" | "sharedChainBuilder";

export interface CpuPersonality {
  /** Null for a level that knows none. */
  playstyle: Playstyle | null;
  /** 0 to 1: how much danger it takes on for a larger attack. The lower, the sooner it clears. */
  aggression: number;
  /** Has already gone into `thinkFrames`. */
  speed: number;
  /** 0 to 1: how readily it leaves its playstyle when the board offers something else. Without a playstyle it means nothing. */
  variation: number;
}

/** In the middle of everything, for a CPU with nothing of its own. */
export const EVEN_PERSONALITY: CpuPersonality = { playstyle: null, aggression: 0.5, speed: 1, variation: 0.5 };

/** Who a CPU is for a whole match: the match's seed, and its seat in the lobby. A tiebreak round numbers its own seats. */
export interface CpuIdentity {
  matchSeed: number;
  seat: number;
}

/** What a CPU needs to know about its board besides the view. In Fusion, that is the chosen games. */
export type CpuBoard = Pick<Exclude<BoardSetup, FusionBoardSetup>, "gameMode" | "rulePreset"> | Pick<FusionBoardSetup, "gameMode" | "games">;

type KnownTier = Exclude<PlaystyleTier, "none">;
const TIERS: readonly KnownTier[] = ["basic", "intermediate", "advanced"];

/** What each tier adds to those before it. */
const ADDED: Record<Exclude<BoardGame, "tetra"> | `tetra ${RulePreset}`, Record<KnownTier, readonly Playstyle[]>> = {
  "tetra modern": { basic: ["quadBuilder"], intermediate: ["backToBacker"], advanced: ["allClearer", "dtCannon", "fourWide"] },
  "tetra classic": { basic: ["quadBuilder"], intermediate: [], advanced: ["fourWide"] },
  blob: { basic: ["bigThree"], intermediate: ["fiveChains"], advanced: ["sixChains"] },
  capsule: { basic: ["virusClearer"], intermediate: ["overThreeCombo"], advanced: [] },
  panel: { basic: ["smallChains"], intermediate: ["largeChains"], advanced: [] },
  fusion: { basic: ["fastClearer"], intermediate: ["sharedChainBuilder"], advanced: [] },
};

/** Every playstyle that a CPU of this tier can have on this board. */
export function playstylesFor(board: CpuBoard, tier: PlaystyleTier): Playstyle[] {
  if (tier === "none") return [];
  const added = ADDED[board.gameMode === "tetra" ? (`tetra ${board.rulePreset}` as const) : board.gameMode];
  return TIERS.slice(0, TIERS.indexOf(tier) + 1).flatMap((own) => added[own]);
}

/** Keeps these rolls apart from each other and from a CPU's random choices in a round. */
const PERSONALITY_STREAM = 0xc91;
const PLAYSTYLE_STREAM = 0xc92;
/** In percent of the level's thinking time. */
const SPEED_RANGE = 15;

/** 0 to 1 in steps of a hundredth, and more often near the middle than at the ends. */
const nearMiddle = (stream: RandomStream) => (nextInt(stream, 51) + nextInt(stream, 51)) / 100;

/** The same for all of a seat's boards in Swap. */
function rollTraits({ matchSeed, seat }: CpuIdentity): Omit<CpuPersonality, "playstyle"> {
  const stream = createStream(mixSeed(matchSeed, PERSONALITY_STREAM, seat));
  const aggression = nearMiddle(stream);
  const speed = (100 - SPEED_RANGE + nextInt(stream, 2 * SPEED_RANGE + 1)) / 100;
  return { aggression, speed, variation: nearMiddle(stream) };
}

/** `turn` is the number of the board among the seat's boards. Every level rolls within the same bounds. */
export function rollPersonality(identity: CpuIdentity, board: CpuBoard, tier: PlaystyleTier, turn = 0): CpuPersonality {
  const pool = playstylesFor(board, tier);
  const roll = nextInt(createStream(mixSeed(identity.matchSeed, PLAYSTYLE_STREAM, identity.seat, turn)), Math.max(1, pool.length));
  return { playstyle: pool[roll] ?? null, ...rollTraits(identity) };
}

/** From -1 to 1, and 0 in the middle: what a planner moves its thresholds by. */
export const boldness = ({ aggression }: Pick<CpuPersonality, "aggression">) => 2 * aggression - 1;

/** What `devotion` is for a CPU that varies the most. */
export const LEAST_DEVOTION = 0.5;
/** From 0.5 to 1.5, and 1 in the middle: what a planner weighs its playstyle's own aims by. */
export const devotion = ({ variation }: Pick<CpuPersonality, "variation">) => LEAST_DEVOTION + 1 - variation;
