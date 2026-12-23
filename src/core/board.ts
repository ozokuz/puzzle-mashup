import type { BoardView, PiecePreview } from "./boardView";
import type { BoardEvent } from "./events";
import type { GameMode, RulePreset } from "./gameModes";
import type { WaitingGarbage } from "./garbage";
import type { BoardSeeds } from "./random";
import { blobBoard } from "./blob/blobBoard";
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

export interface BoardSetup {
  gameMode: GameMode;
  rulePreset: RulePreset;
  start?: PreparedBoard;
}

/** What the outside gives a board during a step. */
export interface BoardContext {
  /** Falling and rising speed in tenths of normal: 10 is normal, 40 is the cap (GDD 3.4). */
  speed: number;
  emit(event: BoardEvent): void;
  /** Called when this game's rules allow garbage to land. Returns what lands, in this game's GARBAGE_SHAPES. */
  takeGarbage(): WaitingGarbage[];
  /** Whether any garbage waits, on the way or about to land. */
  garbageWaiting(): boolean;
}

/**
 * The shared board interface: one module per game. State is plain integer data (see plainData.ts),
 * changed in place by `step`, and depends only on setup, seeds, buttons and the garbage taken.
 */
export interface BoardModule<State = unknown> {
  readonly rulePresets: readonly RulePreset[];
  create(setup: BoardSetup, seeds: BoardSeeds): State;
  /** One frame. `buttons` are held buttons. Emits toppedOut when the player loses. */
  step(state: State, buttons: number, context: BoardContext): void;
  view(state: State, setup: BoardSetup): Omit<BoardView, "gameMode" | "rulePreset" | "waitingGarbage" | "incoming" | "alive">;
  /** How a piece of garbage looks while it waits. */
  garbageShape(garbage: WaitingGarbage): PiecePreview;
}

const BOARDS: Partial<Record<GameMode, BoardModule>> = {
  tetra: tetraBoard,
  blob: blobBoard,
  capsule: capsuleBoard,
  panel: panelBoard,
};

export function boardModule(setup: BoardSetup): BoardModule {
  const module = BOARDS[setup.gameMode];
  if (!module?.rulePresets.includes(setup.rulePreset)) {
    throw new Error(`Not built yet: ${setup.gameMode} ${setup.rulePreset}`);
  }
  return module;
}

/** Every game mode and rule preset that can be played now, for menus and randomized tests. */
export function builtBoards(): BoardSetup[] {
  return (Object.keys(BOARDS) as GameMode[]).flatMap((gameMode) =>
    BOARDS[gameMode]!.rulePresets.map((rulePreset) => ({ gameMode, rulePreset })),
  );
}
