import type { BoardSetup } from "../../src/core/board";
import type { BoardView } from "../../src/core/boardView";
import { ALL_BUTTONS, Button } from "../../src/core/buttons";
import type { MatchEvent } from "../../src/core/events";
import type { GameMode } from "../../src/core/gameModes";
import { createStream, nextInt } from "../../src/core/random";
import { scriptedBlob } from "./scriptedBlob";
import { scriptedTetra } from "./scriptedTetra";

/** Plays one seat. It gets what a person gets: the board view and its own board's events. */
export interface Player {
  /** The buttons held on the next frame. `events` are its board's events from the last frame. */
  buttons(view: BoardView, events: readonly MatchEvent[]): number;
}

/** Who sits in a seat, as data, so that it can go to a worker and into a report. */
export type PlayerSpec =
  | { kind: "random" }
  /**
   * Places pieces by a simple rule of thumb. `mistakes` is the percentage put somewhere random, and
   * `thinkFrames` the wait before moving each piece.
   */
  | { kind: "scripted"; mistakes: number; thinkFrames: number };

type ScriptedSpec = Extract<PlayerSpec, { kind: "scripted" }>;

/** Add a game's scripted player here. */
const SCRIPTED: Partial<Record<GameMode, (spec: ScriptedSpec, seed: number) => Player>> = {
  tetra: scriptedTetra,
  blob: scriptedBlob,
};

export function hasScriptedPlayer(gameMode: GameMode): boolean {
  return SCRIPTED[gameMode] !== undefined;
}

export function createPlayer(spec: PlayerSpec, board: BoardSetup, seed: number): Player {
  if (spec.kind === "random") return randomPlayer(seed);
  const create = SCRIPTED[board.gameMode];
  if (!create) throw new Error(`No scripted player for ${board.gameMode}`);
  return create(spec, seed);
}

export function describePlayer(spec: PlayerSpec): string {
  return spec.kind === "random" ? "random" : `scripted, ${spec.mistakes}% mistakes`;
}

/** Random buttons held for random times. */
function randomPlayer(seed: number): Player {
  const random = createStream(seed);
  let held = 0;
  return {
    buttons() {
      if (nextInt(random, 6) === 0) {
        held = nextInt(random, ALL_BUTTONS + 1) & nextInt(random, ALL_BUTTONS + 1);
        if (nextInt(random, 3) === 0) held |= Button.SoftDrop;
      }
      return held;
    },
  };
}
