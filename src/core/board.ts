import type { BoardView, PiecePreview } from "./boardView";
import type { BoardEvent } from "./events";
import type { GameMode, RulePreset } from "./gameModes";
import type { WaitingGarbage } from "./garbage";
import type { FrameHandling } from "./handling";
import type { BoardSeeds } from "./random";
import type { SidewaysRepeat } from "./repeat";
import type { StackHeight } from "./targeting";
import { blobBoard } from "./blob/blobBoard";
import { fusionBoard } from "./fusion/fusionBoard";
import { fusionCombinations } from "./fusion/fusionRules";
import { capsuleBoard } from "./capsule/capsuleBoard";
import { panelBoard } from "./panel/panelBoard";
import { tetraBoard } from "./tetra/tetraBoard";

/**
 * A starting position, mainly for tests. Rows are strings from top to bottom, resting on the floor.
 * "." is empty; each game defines its other letters. `pieces` are dealt before the random ones.
 */
export interface PreparedBoard {
  rows: string[];
  pieces?: string;
}

/** A board with one game mode. */
export interface GameBoardSetup {
  gameMode: GameMode;
  rulePreset: RulePreset;
  start?: PreparedBoard;
}

/** A board that combines 2–4 game modes. It has no rule preset. */
export interface FusionBoardSetup {
  gameMode: "fusion";
  /** In the order of GAME_MODES. */
  games: GameMode[];
  start?: PreparedBoard;
}

export type BoardSetup = GameBoardSetup | FusionBoardSetup;

/** Waiting garbage that lands together, and how it looks until then. */
export interface IncomingPiece {
  units: number;
  /** Until this frame, at least part of it is on the way. */
  readyFrame: number;
  shape: PiecePreview;
}

/** What the outside gives a board during a step. */
export interface BoardContext {
  /** Falling and rising speed in tenths of normal: 10 is normal, 40 is the cap (GDD 3.4). */
  speed: number;
  /**
   * Set when the player is on another board (GDD 4.2). The board then finishes what it was doing: a piece that was
   * touched falls and locks, an untouched one is gone once it lands, and no other piece, garbage or row comes in.
   */
  left: { touched: boolean } | null;
  /** The player's own handling on this frame. Null if they have none, and on a board that was left. Panel has no use for it. */
  handling: FrameHandling | null;
  emit(event: BoardEvent): void;
  /**
   * Called when this game's rules allow garbage to land. Returns what lands, in this game's GARBAGE_SHAPES.
   * With `exactly`, that is this many units regardless of the landing limit, or nothing if fewer are ready.
   */
  takeGarbage(exactly?: number): WaitingGarbage[];
  /** Whether any garbage waits, on the way or about to land. */
  garbageWaiting(): boolean;
}

/**
 * "piece" while the player has a piece in play, "settling" while something else goes on, and "rest" when nothing
 * would change without the player. Only a board that was left comes to rest, except in Panel, which has no pieces.
 */
export type Activity = "piece" | "settling" | "rest";

/**
 * The shared board interface: one module per game. State is plain integer data (see plainData.ts),
 * changed in place by `step`, and depends only on setup, seeds, buttons and the garbage taken.
 */
export interface BoardModule<State = unknown, Setup extends BoardSetup = BoardSetup> {
  create(setup: Setup, seeds: BoardSeeds): State;
  /** One frame. `buttons` are held buttons. Emits toppedOut when the player loses. */
  step(state: State, buttons: number, context: BoardContext): void;
  view(state: State, setup: Setup): Omit<BoardView, "gameMode" | "rulePreset" | "waitingGarbage" | "incoming" | "alive">;
  /** For Swap. Fusion has none, because it is never one of several boards. */
  activity?(state: State): Activity;
  /** Up to the highest cell at rest. A piece in play and garbage on its way in don't count. */
  stackHeight(state: State): StackHeight;
  /** How a piece of garbage looks while it waits. */
  garbageShape(garbage: WaitingGarbage): PiecePreview;
  /**
   * For a game whose landings differ from each other: all waiting garbage as it will land, soonest first, and
   * how it looks. `waiting` is a copy that this may use up. Without it, everything lands in GARBAGE_SHAPES.
   */
  incoming?(state: State, waiting: WaitingGarbage[], landingLimit: number, frame: number): IncomingPiece[];
}

/** A swap reads and changes these, so that a direction still held goes on from one board to the next (`swapTo`). */
export interface HeldInput {
  /** The buttons of the frame before. */
  heldBefore: number;
  sideways: SidewaysRepeat;
}

/** Any game can be one of Swap's boards, so its state has to have `HeldInput`. */
export interface GameModule<State extends HeldInput = HeldInput> extends BoardModule<State, GameBoardSetup> {
  readonly rulePresets: readonly RulePreset[];
  activity(state: State): Activity;
}

const BOARDS: Partial<Record<GameMode, GameModule>> = {
  tetra: tetraBoard,
  blob: blobBoard,
  capsule: capsuleBoard,
  panel: panelBoard,
};

export function boardModule(setup: BoardSetup): BoardModule {
  if (setup.gameMode === "fusion") {
    if (!fusionCombinations().some((games) => games.join() === setup.games.join())) {
      throw new Error(`Not built yet: Fusion with ${setup.games.join(" and ")}`);
    }
    return fusionBoard;
  }
  const module = BOARDS[setup.gameMode];
  if (!module?.rulePresets.includes(setup.rulePreset)) {
    throw new Error(`Not built yet: ${setup.gameMode} ${setup.rulePreset}`);
  }
  return module;
}

/** Every game mode and rule preset that can be played now, for menus and randomized tests. */
export function builtBoards(): GameBoardSetup[] {
  return (Object.keys(BOARDS) as GameMode[]).flatMap((gameMode) =>
    BOARDS[gameMode]!.rulePresets.map((rulePreset) => ({ gameMode, rulePreset })),
  );
}

/** Every combination that can be played in Fusion now. */
export function fusionBoards(): FusionBoardSetup[] {
  return fusionCombinations().map((games) => ({ gameMode: "fusion", games }));
}

/** A plain name for reports and tests, such as "tetra modern" or "fusion tetra+blob". */
export function describeBoard(board: BoardSetup): string {
  return board.gameMode === "fusion" ? `fusion ${board.games.join("+")}` : `${board.gameMode} ${board.rulePreset}`;
}
